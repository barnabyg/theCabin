import { storeDrinkingWater } from "./rations";
import { openCampaign, renderCampaign } from "./campaign-panel";
import { button, element, jobReason, needsTime, paragraph, setAction, showMessage } from "./ui";
import { gardenNotes, springJobs } from "./garden";
import { buildingNotes, buildingJobs } from "./outbuilding";
import { springBuildMenu } from "./spring-build";
import { buildChoices, cardReason, startBuildBar, type PlanKind } from "./build-bar";
import { openScenario, renderSpring, nextSpringDay } from "./spring-panel";
import { harvestProgress, springDays } from "./spring";
import { renderNight } from "./night-panel";
import { renderDaylight } from "./daylight";
import { ClearArea, Haul, type WorkOrder } from "./haul";
import { nextCabinStep } from "./cabin-guide";
import {
  type Cabin,
  cabinStageCount,
  doorwayOffset,
  footprintTiles,
  fixedObstruction,
  withinFootprint,
  planSize,
  placementOrigin,
  type Facing,
  clearable,
  nearestStorage,
  siteCleared,
  buildingMaterials,
  recipe,
  obstructions,
  obstructionAt,
} from "./cabin";
import { seasonSounds } from "./season-sounds";
import { startLandscape } from "./landscape";
import { startEffects } from "./effects";
import { syncSiteProgress } from "./site-progress";
import { positionTile } from "./map-camera";
import { startCamera } from "./camera-controls";
import { startScene3d, wants3d } from "./scene3d";
import { lookOf } from "./scene3d-look";
import {
  CAPACITY,
  COLS,
  coordinate,
  stockLabel,
  streamBank,
  distance,
  Homestead,
  land,
  openSite,
  quantity,
  wooded,
  type Point,
} from "./world";
import { openMarket, renderMarket } from "./market-panel";
const session = openScenario();
const market = openMarket();
const winter = openCampaign();
const campaign = winter?.campaign;
const trader = campaign?.market ?? market;
const spring = campaign?.market.spring ?? session?.spring;
const growingSeason = market?.spring ?? spring;
const game = trader?.game ?? session?.game ?? new Homestead();
const cabinControls = element("cabin-controls");
const cabinNextElement = element("cabin-next");
if (
  !(cabinControls instanceof HTMLFieldSetElement) ||
  !(cabinNextElement instanceof HTMLButtonElement)
)
  throw new Error("Missing cabin construction controls");
const cabinNext = cabinNextElement;
let guidedCabin: Cabin | undefined;
// The 3D view is opt-in while it reaches parity with the canvas map.
const scene3d = wants3d()
  ? startScene3d(game, element("terrain"), element("viewport"), element("panel-stack"), {
      hover: (point, x, y) => pointerOver(cellAt(point), x, y),
      leave: pointerLeft,
      select: selectFromScene,
      claimed: (event) =>
        game.planning && game.planKind === "Cabin" && event.key.toLowerCase() === "r",
    })
  : undefined;
const mapCamera =
  scene3d?.camera ??
  startCamera(
    element("viewport"),
    element("tiles"),
    element("panel-stack"),
    () => game.position,
    () => landscape.paint(),
  );
// The 3D view draws its own effects and labels.
const effects = scene3d
  ? undefined
  : startEffects(game, element("tiles"), element("terrain"), () => landscape.paint());
const landscape = startLandscape(game, () => campaign?.season, mapCamera.sync, effects);
const buildKinds = buildChoices(!!spring, !!campaign);
const renderBuildBar = startBuildBar(element("build-bar"), landscape.thumbnail, chooseBuilding);
// Choosing a card enters placement for that building; choosing it again leaves.
function chooseBuilding(kind: PlanKind) {
  if (game.planning && game.planKind === kind) {
    leavePlacement();
    return;
  }
  game.planKind = kind;
  game.preview = placementOrigin(kind, game.position, game.planFacing);
  game.planning = true;
  render();
}
function leavePlacement() {
  game.planning = false;
  render();
  element("build").focus();
}
let revealed = { ...game.position };
// The sound toggle also mutes labour sounds, so every scenario shows it.
const sound = seasonSounds();
let haul: WorkOrder | undefined = winter?.haul ?? session?.haul;
let ticker: number | undefined;
function scenarioEnded() {
  return campaign?.ended ?? spring?.ended ?? false;
}
function stopTimer() {
  window.clearInterval(ticker);
  ticker = undefined;
}
function advanceHaul() {
  if (!haul) return;
  haul.advance(game);
  if (haul.finished || haul.paused) stopTimer();
  if (haul instanceof ClearArea && haul.finished) {
    const own = blueprintAt(haul.origin, haul.facing);
    if (own) {
      // The blueprint was reserved first, so hand straight over to the cabin guide.
      guidedCabin = own;
      game.message = `Cabin site ${coordinate(own.origin)} cleared. Materials are stored at ${coordinate(haul.storage)}.`;
      haul = undefined;
    } else {
      game.preview = { ...haul.origin };
      game.planKind = "Cabin";
      game.planFacing = haul.facing;
    }
  }
  render();
}
function blueprintAt(origin: Point, facing: Facing) {
  return game.cabins.find((cabin) => !distance(cabin.origin, origin) && cabin.facing === facing);
}
// Clear a reserved or previewed footprint, stacking its timber and stone at `storage`.
function clearSite(storage: Point) {
  haul = new ClearArea({ ...game.preview }, storage, game.planFacing);
  game.planning = false;
  startHaul();
}
function startHaul() {
  stopTimer();
  advanceHaul();
  if (haul && !haul.finished && !haul.paused) ticker = window.setInterval(advanceHaul, 320);
}
document.addEventListener("visibilitychange", () => {
  if (
    !document.hidden ||
    (!spring && !(haul instanceof ClearArea)) ||
    !haul ||
    haul.finished ||
    haul.paused
  )
    return;
  haul.paused = true;
  stopTimer();
  render();
});
const haulToggle = button(element("haul-controls"), "Pause haul", () => {
  if (!haul || haul.finished) return;
  haul.paused = !haul.paused;
  if (haul.paused) {
    stopTimer();
    render();
  } else startHaul();
});
const cancelClearing = button(element("haul-controls"), "Cancel clearing", () => {
  haltHaul();
  game.message = "Clearing cancelled. Materials remain where the settler left them.";
  render();
});
function renderHaul() {
  element("haul").hidden = !haul;
  if (!haul) return;
  const clearing = haul instanceof ClearArea;
  cancelClearing.hidden = !clearing || !haul.paused;
  const status = haul.paused ? "Paused" : clearing ? "Clearing" : "Hauling";
  element("haul-summary").textContent =
    haul instanceof ClearArea
      ? `${haul.finished ? "Ready to reserve" : status} · Cabin site ${coordinate(haul.origin)} · Storage at ${coordinate(haul.storage)}`
      : `${haul.finished ? "Haul complete" : status} · ${haul.material} · ${coordinate(haul.source)} → ${coordinate(haul.cabin.origin)}`;
  const load = element("haul-load");
  element("haul-controls").hidden = haul.finished;
  load.textContent = `Settler at ${coordinate(game.position)} · ${stockLabel(game.load)}`;
  haulToggle.disabled = game.planning || !!trader?.inTown;
  setAction(haulToggle, `${haul.paused ? "Resume" : "Pause"} ${clearing ? "clearing" : "haul"}`, {
    reason: game.planning ? "Close the build menu first" : "Return from town first",
  });
}
const cells: HTMLButtonElement[] = [];
const tiles = element("tiles");
for (let y = 0; y < 7; y++)
  for (let x = 0; x < COLS; x++) {
    const p = { x, y },
      cell = document.createElement("button");
    cell.type = "button";
    cell.className = "cell";
    positionTile(cell, p);
    cell.setAttribute("aria-label", coordinate(p));
    tiles.append(cell);
    cells.push(cell);
  }
const cellAt = (p?: Point) => (p ? cells[p.y * COLS + p.x] : undefined);
// A click in the 3D view goes through the tile button, as a keyboard press would.
function selectFromScene(p: Point) {
  const cell = cellAt(p);
  cell?.focus({ preventScroll: true });
  cell?.click();
}
function pointerTile(event: MouseEvent) {
  const object = game.planning ? undefined : landscape.pickObject(event);
  if (object) return cells[object.y * COLS + object.x];
  return event.target instanceof HTMLButtonElement ? event.target : undefined;
}
let hovered: HTMLButtonElement | undefined;
function highlight(tile?: HTMLButtonElement) {
  if (hovered === tile) return;
  hovered?.classList.remove("hovered");
  hovered = tile;
  tile?.classList.add("hovered");
}
function pointForTile(tile: EventTarget | null | undefined) {
  if (!(tile instanceof HTMLButtonElement)) return;
  const index = cells.indexOf(tile);
  if (index >= 0) return { x: index % COLS, y: Math.floor(index / COLS) };
}
let placeButton: HTMLButtonElement | undefined;
let showingModel = false;
function previewTile(pointer: Point) {
  const point = placementOrigin(game.planKind, pointer, game.planFacing);
  if (showingModel && !distance(point, game.preview)) return;
  game.preview = point;
  refreshPlan(true);
  landscape.redraw();
}
tiles.addEventListener("click", (event) => {
  if (game.night || scenarioEnded() || trader?.inTown || (market && !game.daylight)) return;
  const tile = event.detail ? pointerTile(event) : event.target;
  const point = pointForTile(tile);
  if (!point || !(tile instanceof HTMLButtonElement)) return;
  if (tile !== event.target) tile.focus({ preventScroll: true });
  if (game.planning) {
    previewTile(point);
    placeButton?.click();
    return;
  }
  game.selected = point;
  const cabin = game.cabins.find((c) => c.contains(point) && !c.complete);
  if (cabin) guidedCabin = cabin;
  render();
});
function hidePointerModel() {
  if (game.planning && showingModel) {
    showingModel = false;
    setPreview(placeButton && !placeButton.disabled, false);
    landscape.redraw();
  }
}
const planTip = element("plan-tip");
let pointer: { x: number; y: number } | undefined;
let hoveredPoint: Point | undefined;
// The walk preview stays off whenever the settler cannot take a walk order.
function walkPreviewAllowed() {
  return !(
    game.planning ||
    game.night ||
    scenarioEnded() ||
    trader?.inTown ||
    (market && !game.daylight) ||
    (haul && !haul.paused && !haul.finished)
  );
}
// Repaint only when the hovered tile changes, not on every pointer move.
function hoverTile(point?: Point) {
  const next = point && walkPreviewAllowed() ? point : undefined;
  if (next === hoveredPoint || (next && hoveredPoint && !distance(next, hoveredPoint))) return;
  hoveredPoint = next;
  landscape.setHover(next);
  scene3d?.setHover(next);
  landscape.paint();
}
function walkTip(point: Point): [string, boolean] {
  const { minutes } = game.walkJob(point);
  if (!minutes) return [`${coordinate(point)} · Settler is here`, false];
  return minutes > game.daylight
    ? [`${coordinate(point)} · ${minutes} min walk · Not enough daylight`, true]
    : [`${coordinate(point)} · ${minutes} min walk`, false];
}
// Beside the pointer: in placement, why a plan can or cannot go here (field notes keep the
// full list); otherwise the hovered coordinate and the walk there.
function showPointerTip() {
  const planTipShown = game.planning && showingModel;
  planTip.hidden = !pointer || !(planTipShown || hoveredPoint);
  if (!pointer || planTip.hidden) return;
  if (planTipShown) {
    const blocked = obstructions(game, game.preview, planSize(game.planKind, game.planFacing));
    const reason = blocked[0] ?? (placeButton?.disabled ? "Not available now" : "Click to place");
    planTip.textContent = blocked.length > 1 ? `${reason} · +${blocked.length - 1} more` : reason;
    planTip.classList.toggle("blocked", !!placeButton?.disabled);
  } else if (hoveredPoint) {
    const [text, blocked] = walkTip(hoveredPoint);
    planTip.textContent = text;
    planTip.classList.toggle("blocked", blocked);
  }
  const bounds = element("viewport").getBoundingClientRect();
  planTip.style.left = `${pointer.x - bounds.left + 16}px`;
  planTip.style.top = `${pointer.y - bounds.top + 18}px`;
}
function pointerOver(tile: HTMLButtonElement | undefined, clientX: number, clientY: number) {
  pointer = { x: clientX, y: clientY };
  if (game.planning) {
    highlight();
    const point = pointForTile(tile);
    if (point) previewTile(point);
    else hidePointerModel();
  } else {
    highlight(tile);
    hoverTile(pointForTile(tile));
  }
  showPointerTip();
}
tiles.addEventListener("pointermove", (event) =>
  pointerOver(pointerTile(event), event.clientX, event.clientY),
);
tiles.addEventListener("focusin", (event) => {
  const point = pointForTile(event.target);
  // The 3D view draws its own ring for keyboard focus on the hidden tile buttons.
  if (event.target instanceof HTMLElement && event.target.matches(":focus-visible"))
    scene3d?.setFocus(point);
  if (game.planning && point) previewTile(point);
});
tiles.addEventListener("focusout", () => scene3d?.setFocus());
function pointerLeft() {
  pointer = undefined;
  highlight();
  hidePointerModel();
  hoverTile();
  showPointerTip();
}
tiles.addEventListener("pointerleave", pointerLeft);
function siteName(p: Point) {
  for (const [site, name] of [
    [wooded, "Wooded site"],
    [openSite, "Open site"],
  ] as const)
    if (withinFootprint(site, p)) return name;
  return "Clearing";
}
element("build").onclick = () => {
  if (haul && !haul.finished) {
    haul.paused = true;
    stopTimer();
  }
  game.planning = !game.planning;
  // Reopen on the last building chosen, unless this scenario or the hour rules it out.
  if (game.planning && (!buildKinds.includes(game.planKind) || cardReason(game.planKind, game)))
    game.planKind = "Cabin";
  render();
};
function renderMenu() {
  element("build").textContent =
    campaign && !game.cabins.length && game.planKind === "Cabin" && !game.planning
      ? "Build menu · Compare cabin sites"
      : "Build menu";
  const menu = element("plan-menu");
  menu.hidden = !game.planning;
  menu.replaceChildren();
  if (!game.planning) return;
  if (spring) {
    const place = springBuildMenu(menu, game, render);
    if (place) return place;
  }
  const h = document.createElement("h2");
  h.textContent = "Cabin & stone hearth";
  menu.append(h);
  paragraph(menu, "Shelter for the night. The hearth burns split firewood.");
  paragraph(menu, `Recipe · ${recipe.logs} logs, ${recipe.stone} stone`);
  paragraph(menu, `Held · ${stockLabel(game.load)}`);
  paragraph(
    menu,
    `Shortfall · ${Math.max(0, recipe.logs - game.load.logs)} logs, ${Math.max(0, recipe.stone - game.load.stone)} stone`,
  );
  if (campaign && !game.cabins.length)
    paragraph(
      menu,
      "Clear the wooded site at D4 to gather timber and stone there, or make the longer haul to the open site at K4 and skip clearing.",
    );
  paragraph(menu, "Point where the cabin door should stand, or choose a site below.");
  for (const [name, site] of [
    ["Open site", openSite],
    ["Wooded site", wooded],
  ] as const)
    button(menu, name, () => {
      game.preview = { ...site };
      game.planFacing = "south";
      render();
    });
  const size = planSize("Cabin", game.planFacing);
  paragraph(
    menu,
    `Footprint · ${coordinate(game.preview)} · ${size.width} × ${size.height} tiles · Door faces ${game.planFacing}`,
  );
  button(menu, "Rotate", rotatePlan, false, {
    detail: `Turn the door to face ${game.planFacing === "south" ? "east" : "south"} · R`,
  });
  const blocked = obstructions(game, game.preview, size);
  const clearingSite =
    haul instanceof ClearArea &&
    !haul.finished &&
    !distance(game.preview, haul.origin) &&
    haul.facing === game.planFacing;
  paragraph(
    menu,
    blocked.join(" / ") || (clearingSite ? "Clearing order in progress" : "Footprint clear"),
  );
  if (!clearingSite && clearable(game, game.preview, size)) {
    const storage = game.storage ?? nearestStorage(game, game.preview, size);
    if (storage) {
      paragraph(
        menu,
        game.storage
          ? `Cleared timber and stone go to storage at ${coordinate(storage)}.`
          : `Cleared timber and stone go to ${coordinate(storage)}, the nearest open ground.`,
      );
      button(menu, `Reserve and clear · storage at ${coordinate(storage)}`, () => {
        game.storage ??= { ...storage };
        game.reserve(true);
        guidedCabin = game.cabins.at(-1);
        clearSite(storage);
      });
    }
  }
  const reserve = button(
    menu,
    "Reserve footprint",
    () => {
      game.reserve();
      guidedCabin = game.cabins.at(-1);
      render();
      if (!element("cabin-guide").hidden) cabinNext.focus();
    },
    blocked.length > 0 || clearingSite,
    { reason: blocked.length ? "Footprint blocked" : "Clearing in progress" },
  );
  button(menu, "Return to clearing", leavePlacement);
  return reserve;
}
// Turn the cabin about its doorway tile, keeping the footprint on buildable land.
function rotatePlan() {
  const door = doorwayOffset("Cabin", game.planFacing);
  const pointer = { x: game.preview.x + door.x, y: game.preview.y + door.y };
  game.planFacing = game.planFacing === "south" ? "east" : "south";
  game.preview = placementOrigin("Cabin", pointer, game.planFacing);
  render();
}
function setPreview(allowed: boolean | undefined, showModel: boolean) {
  landscape.setPreview(allowed, showModel);
  scene3d?.setPreview(allowed, showModel);
}
function refreshPlan(showModel: boolean) {
  placeButton = renderMenu();
  showingModel = !!placeButton && showModel;
  setPreview(placeButton && !placeButton.disabled, showingModel);
  for (const [i, cell] of cells.entries()) {
    const tile = { x: i % COLS, y: Math.floor(i / COLS) };
    const reason =
      game.planning && withinFootprint(game.preview, tile, planSize(game.planKind, game.planFacing))
        ? obstructionAt(game, tile)
        : undefined;
    if (reason) cell.setAttribute("aria-description", `${reason} blocks this footprint`);
    else cell.removeAttribute("aria-description");
  }
}
function haltHaul() {
  stopTimer();
  haul = undefined;
}
function restFromWork() {
  if (haul instanceof ClearArea) {
    stopTimer();
    if (!haul.finished) haul.paused = true;
  } else haltHaul();
}
function renderCabinGuide() {
  const guide = element("cabin-guide");
  if (!guidedCabin || guidedCabin.complete)
    guidedCabin = game.cabins.find((c) => !c.complete) ?? guidedCabin;
  const cabin = guidedCabin;
  guide.hidden =
    !cabin ||
    game.planning ||
    !!game.night ||
    scenarioEnded() ||
    !!trader?.inTown ||
    !!(haul && !haul.finished) ||
    (cabin.complete && !cabin.contains(game.selected));
  if (!cabin || guide.hidden) return;
  element("cabin-stage").textContent =
    `Cabin at ${coordinate(cabin.origin)} · ${cabin.complete ? "Complete" : `Stage ${cabin.stage + 1} of ${cabinStageCount}`}`;
  element("cabin-heading").textContent = cabin.nextStage?.label ?? "Cabin complete";
  if (!siteCleared(game, cabin)) {
    // A blueprint reserved over trees or rock waits for its clearing order.
    const storage = game.storage ?? nearestStorage(game, cabin.origin, cabin.size);
    element("cabin-instruction").textContent =
      "Fell the trees and break the rock on the footprint before the sills can go down.";
    cabinControls.hidden = !storage;
    if (!storage) return;
    const label = `Clear site · storage at ${coordinate(storage)}`;
    cabinNext.disabled = false;
    setAction(cabinNext, label);
    cabinNext.setAttribute("aria-label", `Next step · ${label}`);
    cabinNext.onclick = () => {
      game.storage ??= { ...storage };
      game.preview = { ...cabin.origin };
      game.planFacing = cabin.facing;
      clearSite(storage);
    };
    return;
  }
  const { note, job } = nextCabinStep(game, cabin);
  const shortDay = job && job.minutes > game.daylight;
  element("cabin-instruction").textContent = shortDay
    ? `${note} This step needs ${job.minutes} minutes of daylight. You have ${game.daylight} left.`
    : note;
  cabinControls.hidden = !job;
  if (!job) {
    cabinNext.onclick = null;
    return;
  }
  const label = `${job.label} · ${job.minutes} min`;
  cabinNext.disabled = !!shortDay;
  setAction(cabinNext, label, { reason: needsTime(job.minutes, game.daylight) });
  cabinNext.setAttribute("aria-label", `Next step · ${label}`);
  cabinNext.onclick = () => {
    game.commit(job);
    game.selected = { ...game.position };
    render();
  };
}
function render() {
  if (haul instanceof ClearArea) {
    const own = blueprintAt(haul.origin, haul.facing);
    const tiles = footprintTiles(haul.origin, haul.size);
    if (
      own
        ? tiles.some((tile) => fixedObstruction(game, tile, own))
        : haul.finished
          ? obstructions(game, haul.origin, haul.size).length > 0
          : tiles.some((tile) => fixedObstruction(game, tile))
    )
      haltHaul();
  }
  if (!campaign && spring && spring.day <= springDays) {
    const { cabin, well, stored } = harvestProgress(game);
    spring.won = cabin && well && stored > 0;
    if (spring.won) haltHaul();
  }
  if (!game.daylight && !market && !game.night && !scenarioEnded()) {
    restFromWork();
    if (campaign) campaign.rest();
    else if (spring) nextSpringDay(game, spring);
    else game.beginNight();
  }
  if (game.night || scenarioEnded()) haltHaul();
  element("build").hidden = !!market || !!game.night || scenarioEnded();
  element("field-notes").hidden = !!game.night || scenarioEnded();
  element("storage-key").hidden = !game.storage;
  element("walk-controls").hidden = game.planning;
  element("placement-controls").hidden = !game.planning;
  element("build").setAttribute("aria-expanded", String(game.planning));
  renderBuildBar(game, buildKinds);
  refreshPlan(game.planning);
  renderHaul();
  renderCabinGuide();
  const p = game.selected,
    plot = game.plot(p);
  element("tile-title").textContent = `${siteName(p)} · ${coordinate(p)}`;
  const info = element("inspect");
  info.replaceChildren();
  const atStorage = game.storage && !distance(p, game.storage);
  if (atStorage) paragraph(info, "Storage area");
  if (spring && streamBank(p)) paragraph(info, "Stream bank · Draw water here.");
  if (growingSeason && plot.site?.kind === "Garden") {
    paragraph(info, "Garden");
    if (market && !market.sowingOpen && !plot.site.crop)
      paragraph(info, "Too late to finish sowing before sundown.");
    for (const note of gardenNotes(plot.site, growingSeason)) paragraph(info, note);
  }
  const plan = game.cabins.find((c) => c.contains(p));
  if (plot.site && plot.site.kind !== "Garden")
    for (const note of buildingNotes(plot.site, game.load, !!campaign)) paragraph(info, note);
  if (plan) {
    paragraph(info, `${plan.progress} · ${coordinate(plan.origin)}`);
    if (plan.complete)
      paragraph(
        info,
        `Hearth · ${plan.hearth.fuel} firewood · ${plan.hearth.lit ? "Lit" : "Unlit"}`,
      );
    paragraph(info, `Held · ${stockLabel(game.load)}`);
    paragraph(info, `Delivered · ${plan.delivered.logs} logs, ${plan.delivered.stone} stone`);
    paragraph(
      info,
      `Outstanding · ${plan.remaining("logs")} logs, ${plan.remaining("stone")} stone`,
    );
  }
  paragraph(
    info,
    plot.rawStone
      ? `Raw rock · Yields ${plot.rawStone} stone with a pickaxe`
      : (plot.timber ?? "Grassland"),
  );
  if (quantity(plot.stock)) paragraph(info, `On the ground · ${stockLabel(plot.stock)}`);
  const steps = distance(game.position, p);
  paragraph(
    info,
    steps
      ? `${steps} tiles away · ${game.pace} min per step`
      : `Settler is here · ${game.pace} min per step`,
  );
  const actions = element("actions");
  actions.replaceChildren();
  if (
    !market &&
    !game.planning &&
    !plot.timber &&
    !plot.rawStone &&
    !fixedObstruction(game, p) &&
    (!haul || haul.finished || (haul.paused && !(haul instanceof ClearArea)))
  ) {
    button(actions, game.storage ? "Move storage area here" : "Mark storage area", () => {
      game.storage = { ...p };
      if (haul instanceof ClearArea) haltHaul();
      game.message = `Storage area marked at ${coordinate(p)}.`;
      render();
    });
  }
  const jobs = game.jobs();
  if (!steps && growingSeason) jobs.push(...springJobs(game, growingSeason, market?.sowingOpen));
  if (!steps && campaign) jobs.push(...storeDrinkingWater(game));
  if (!steps && trader) jobs.push(...trader.jobs());
  if (!steps && plot.site && plot.site.kind !== "Garden")
    jobs.push(...buildingJobs(plot.site, game.load));
  for (const job of game.planning || (haul && !haul.paused && !haul.finished) ? [] : jobs)
    button(
      actions,
      `${job.label} · ${job.minutes} min`,
      () => {
        game.commit(job);
        render();
      },
      job.enabled === false || job.minutes > game.daylight,
      { reason: jobReason(job, game.daylight) },
    );
  if (!game.planning && (!haul || haul.finished || haul.paused) && !steps && !quantity(game.load)) {
    for (const cabin of game.cabins)
      for (const material of buildingMaterials) {
        if (!cabin.remaining(material) || !plot.stock[material]) continue;
        const route = new Haul({ ...p }, cabin, material);
        button(
          actions,
          `Repeat haul · ${material} to ${coordinate(cabin.origin)} · ${route.firstTripMinutes} min first load, ${route.repeatTripMinutes} min per repeat`,
          () => {
            haul = route;
            startHaul();
          },
          game.daylight < route.firstTripMinutes,
          {
            verb: `Repeat haul · ${material} → ${coordinate(cabin.origin)}`,
            chip: `${route.firstTripMinutes} min`,
            detail: `${route.firstTripMinutes} min first load, ${route.repeatTripMinutes} min per repeat`,
            reason: needsTime(route.firstTripMinutes, game.daylight),
          },
        );
      }
  }
  element("load").textContent = `${stockLabel(game.load)} (${quantity(game.load)}/${CAPACITY})`;
  element("clock").textContent =
    `${Math.floor(game.daylight / 60)}h ${String(game.daylight % 60).padStart(2, "0")}m`;
  renderDaylight(
    game.daylight,
    game.night?.outcome ? "dawn" : game.night || !game.daylight ? "dark" : "day",
  );
  if (campaign)
    renderCampaign(campaign, haul, render, () => {
      restFromWork();
      campaign.rest();
      render();
    });
  else if (market) renderMarket(market, render);
  else if (spring)
    renderSpring(game, spring, haul, () => {
      restFromWork();
      nextSpringDay(game, spring);
      render();
    });
  else renderNight(game, render, haltHaul, !!haul && !haul.paused && !haul.finished);
  showMessage(game.message);
  for (const [i, cell] of cells.entries())
    cell.setAttribute("aria-pressed", String(i === p.y * COLS + p.x));
  if (campaign) sound(campaign);
  if (distance(revealed, game.position)) {
    revealed = { ...game.position };
    mapCamera.reveal(game.position);
  }
  if (!walkPreviewAllowed()) {
    hoveredPoint = undefined;
    landscape.setHover();
    scene3d?.setHover();
  }
  showPointerTip();
  if (!scene3d) syncSiteProgress(game, tiles);
  landscape.paint();
  scene3d?.setLook(lookOf(campaign));
  scene3d?.sync();
  effects?.sync();
}
const panelToggle = element("panel-toggle");
panelToggle.onclick = () => {
  const stack = element("panel-stack");
  stack.hidden = !stack.hidden;
  panelToggle.textContent = stack.hidden ? "Show panels" : "Hide panels";
  panelToggle.setAttribute("aria-expanded", String(!stack.hidden));
};
const directions: Record<string, Point> = {
  arrowup: { x: 0, y: -1 },
  w: { x: 0, y: -1 },
  arrowdown: { x: 0, y: 1 },
  s: { x: 0, y: 1 },
  arrowleft: { x: -1, y: 0 },
  a: { x: -1, y: 0 },
  arrowright: { x: 1, y: 0 },
  d: { x: 1, y: 0 },
};
window.addEventListener("keydown", (event) => {
  if (game.planning && event.key === "Escape") {
    leavePlacement();
    return;
  }
  if (
    game.planning &&
    game.planKind === "Cabin" &&
    event.key.toLowerCase() === "r" &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.metaKey
  ) {
    event.preventDefault();
    rotatePlan();
    return;
  }
  if (trader?.inTown || (market && !game.daylight)) return;
  if (game.night || scenarioEnded() || game.planning || (haul && !haul.paused && !haul.finished))
    return;
  if (event.ctrlKey || event.altKey || event.metaKey) return;
  // In the 3D view WASD pans the camera, so only the arrow keys walk.
  if (scene3d && !event.key.startsWith("Arrow")) return;
  const delta = directions[event.key.toLowerCase()];
  if (!delta) return;
  event.preventDefault();
  const p = { x: game.position.x + delta.x, y: game.position.y + delta.y };
  if (land(p) && game.walk(p)) {
    game.selected = p;
    game.message = `Walked to ${coordinate(p)}`;
    render();
  }
});
if (scene3d) {
  element("walk-controls").innerHTML =
    "Arrow keys to walk <span>·</span> <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> to pan, " +
    "<kbd>Q</kbd><kbd>E</kbd> to turn, <kbd>R</kbd><kbd>F</kbd> to tilt, <kbd>Home</kbd> to reset " +
    "<span>·</span> Click a tile to inspect <span>·</span> Scroll to zoom, drag to pan, right-drag to turn";
  // Scenario links keep the player in the 3D view.
  for (const link of document.querySelectorAll<HTMLAnchorElement>("header nav a")) {
    const url = new URL(link.href);
    url.searchParams.set("view", "3d");
    link.href = url.href;
  }
}
mapCamera.reset();
render();
