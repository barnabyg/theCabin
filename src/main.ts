import { buildChoices, cardReason, type PlanKind, startBuildBar } from "./build-bar";
import {
  blockedSummary,
  buildingMaterials,
  type Cabin,
  cabinMinutes,
  cabinStageCount,
  clearable,
  doorwayOffset,
  type Facing,
  fixedObstruction,
  footprintTiles,
  nearestStorage,
  obstructionAt,
  obstructions,
  placementOrigin,
  planSize,
  recipeFor,
  siteCleared,
  withinFootprint,
} from "./cabin";
import { nextCabinStep } from "./cabin-guide";
import { clockTime, dateLabel, dateOf, daylightOn, timeOfDay, winterAlmanac } from "./calendar";
import { renderCampTutorial } from "./camp-tutorial";
import { openCampaign, renderCampaign } from "./campaign-panel";
import { renderDaylight } from "./daylight";
import { gardenNotes, gardenJobs } from "./garden";
import { BuildStage, ClearArea, Haul, TimberWork, type WorkOrder, WorkUntilDone } from "./haul";
import { clearing, plotIndex, plotTiles } from "./map-grid";
import { road, trapline } from "./market";
import type { Shelter } from "./night";
import { buildingJobs, buildingNotes } from "./outbuilding";
import { drinkingPailJobs, forageWait, forageForFood, storeDrinkingWater } from "./rations";
import { requestedRules } from "./rules";
import { startScene3d } from "./scene3d";
import { lookOf } from "./scene3d-look";
import { seasonSounds } from "./season-sounds";
import { soundPanel } from "./sound-panel";
import { singleTileBuildMenu } from "./build-menu";
import { campKinds } from "./tent";
import {
  button,
  confirmDaylight,
  element,
  jobReason,
  needsTime,
  paragraph,
  setAction,
  showMessage,
} from "./ui";
import { gravel } from "./woodlot";
import { hoursDone } from "./work";
import {
  coordinate,
  distance,
  type Job,
  land,
  type Point,
  packCapacity,
  quantity,
  amountLabel,
  type Stock,
  stocked,
  stockLabel,
  streamBank,
  timberName,
  timberTask,
} from "./world";

const winter = openCampaign();
const { campaign } = winter;
const trader = campaign.market;
const { game, spring } = trader;
const almanac = winterAlmanac;
const rules = requestedRules(location.search);
if (rules) game.rules = rules;
const cabinControls = element("cabin-controls");
const cabinNextElement = element("cabin-next");
if (
  !(cabinControls instanceof HTMLFieldSetElement) ||
  !(cabinNextElement instanceof HTMLButtonElement)
)
  throw new Error("Missing cabin construction controls");
const cabinNext = cabinNextElement;
let guidedCabin: Cabin | undefined;
const scene3d = startScene3d(game, element("terrain"), element("panel-stack"), {
  hover: (point, x, y) => pointerOver(point, x, y),
  leave: pointerLeft,
  select: selectFromScene,
  move: moveTo,
  claimed: (event) => game.planning && game.planKind === "Cabin" && event.key.toLowerCase() === "r",
  places: [
    { text: `TOWN ROAD · ${coordinate(road)}`, tile: road },
    { text: "TRAPLINE", tile: trapline, furReady: () => !trader.trapChecked },
  ],
});
// Keep names and counts as selectable text. Pictures are decorative and shared
// by the pack, haul summary and ground inventory.
function illustratedStock(stock: Stock) {
  const result = document.createDocumentFragment();
  for (const material of stocked(stock)) {
    if (result.childNodes.length) result.append(", ");
    const item = document.createElement("span");
    item.className = "stock-item";
    item.append(scene3d.resourcePicture(material), amountLabel(material, stock[material]));
    result.append(item);
  }
  if (!result.childNodes.length) result.append("Empty");
  return result;
}
const mapCamera = scene3d.camera;
const buildKinds = buildChoices();
const renderBuildBar = startBuildBar(
  element("build-bar"),
  scene3d.thumbnail,
  scene3d.resourcePicture,
  chooseBuilding,
);
function chooseBuilding(kind: PlanKind) {
  if (game.planning && game.planKind === kind) return;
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
soundPanel();
const sound = seasonSounds();
let haul: WorkOrder | undefined = winter.haul;
let ticker: number | undefined;
function gameEnded() {
  return campaign.ended;
}
function stopTimer() {
  window.clearInterval(ticker);
  ticker = undefined;
}
function workNightCheck(shelter: Shelter | undefined) {
  if (spring.day >= spring.lastDay)
    return "Last day · The work order stops an hour before dark. The game ends tonight.";
  return campaign.orderNightStop(shelter);
}
// Resume at dawn unless the weather needs preparation.
function endWorkDay(order: WorkUntilDone) {
  order.dusk = false;
  campaign.rest();
  if (gameEnded()) return;
  const dawn = campaign.orderDawnStop();
  order.paused = !!dawn;
  game.message = dawn ?? `Morning · The work order carries on with ${order.title.toLowerCase()}.`;
}
// Resuming after an evening warning lets this order use the rest of that day.
let eveningWarning: WorkOrder | undefined;
let eveningOverride: { order: WorkOrder; day: number } | undefined;
function advanceHaul() {
  if (!haul) return;
  if (
    !(haul instanceof WorkUntilDone) &&
    !(eveningOverride?.order === haul && eveningOverride.day === campaign.market.spring.day)
  ) {
    const job = haul.next(game);
    const warning =
      job && job.enabled !== false && job.minutes <= game.daylight && campaign.restWarning(job);
    if (warning) {
      haul.paused = true;
      eveningWarning = haul;
      stopTimer();
      game.message = `Paused before ${job.label.toLowerCase()}. ${warning} Resume to continue anyway today, or head back to camp.`;
      render();
      return;
    }
  }
  haul.advance(game);
  if (haul instanceof WorkUntilDone && haul.dusk) endWorkDay(haul);
  if (haul instanceof WorkUntilDone && haul.finished) haul = undefined;
  if (!haul || haul.finished || haul.paused) stopTimer();
  if (haul instanceof ClearArea && haul.finished) {
    const own = blueprintAt(haul.origin, haul.facing);
    if (own) {
      // The blueprint was reserved first, so hand straight over to the cabin guide.
      guidedCabin = own;
      game.message = "Cabin site cleared. Materials are in the storage area.";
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
  if (haul instanceof WorkUntilDone) {
    haul.nightCheck = workNightCheck;
    haul.preparationMinutes = campaign.orderPreparationMinutes.bind(campaign);
  }
  advanceHaul();
  if (haul && !haul.finished && !haul.paused) ticker = window.setInterval(advanceHaul, 320);
}
document.addEventListener("visibilitychange", () => {
  if (!document.hidden || !haul || haul.finished || haul.paused) return;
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
  } else {
    if (eveningWarning === haul) {
      eveningOverride = { order: haul, day: campaign.market.spring.day };
      eveningWarning = undefined;
    }
    startHaul();
  }
});
const cancelOrder = button(element("haul-controls"), "Cancel clearing", () => {
  const work = haul instanceof WorkUntilDone;
  haltHaul();
  game.message = work
    ? "Work order cancelled. The hours worked stay with the task."
    : "Clearing cancelled. Materials remain where the settler left them.";
  render();
});
function renderHaul() {
  element("haul").hidden = !haul;
  if (!haul) return;
  const clearing = haul instanceof ClearArea;
  const work = haul instanceof WorkUntilDone;
  cancelOrder.hidden = !(clearing || work) || !haul.paused;
  setAction(cancelOrder, work ? "Cancel work" : "Cancel clearing");
  const status = haul.paused ? "Paused" : clearing ? "Clearing" : work ? "Working" : "Hauling";
  // Tile names stay out of the text and in a data attribute for tests and tools.
  element("haul-summary").dataset.route =
    haul instanceof ClearArea
      ? `${coordinate(haul.origin)} → ${coordinate(haul.storage)}`
      : haul instanceof WorkUntilDone
        ? coordinate(haul.site)
        : `${coordinate(haul.source)} → ${coordinate(haul.cabin.origin)}`;
  element("haul-summary").textContent =
    haul instanceof ClearArea
      ? `${haul.finished ? "Ready to reserve" : status} · Cabin site · Materials to storage`
      : haul instanceof WorkUntilDone
        ? `${status} · ${haul.title} · Until done`
        : `${haul.finished ? "Haul complete" : status} · ${haul.material} → cabin`;
  const load = element("haul-load");
  element("haul-controls").hidden = haul.finished;
  load.replaceChildren("Pack · ", illustratedStock(game.load));
  haulToggle.disabled = game.planning || trader.inTown;
  const noun = clearing ? "clearing" : work ? "work" : "haul";
  setAction(haulToggle, `${haul.paused ? "Resume" : "Pause"} ${noun}`, {
    reason: game.planning ? "Close the build menu first" : "Return from town first",
  });
}
const cells = new Map<number, HTMLButtonElement>();
const tiles = element("tiles");
for (const [i, p] of plotTiles.entries()) {
  if (!land(p)) continue;
  const cell = document.createElement("button");
  cell.dataset.plot = String(i);
  cell.type = "button";
  cell.className = "cell";
  cell.setAttribute("aria-label", coordinate(p));
  tiles.append(cell);
  cells.set(i, cell);
}
const cellAt = (p?: Point) => (p ? cells.get(plotIndex(p)) : undefined);
// A click on the map goes through the tile button, as a keyboard press would.
function selectFromScene(p: Point) {
  const cell = cellAt(p);
  cell?.focus({ preventScroll: true });
  cell?.click();
}
function pointForTile(tile: EventTarget | null | undefined) {
  if (!(tile instanceof HTMLButtonElement)) return;
  return plotTiles[Number(tile.dataset.plot)];
}
let placeButton: HTMLButtonElement | undefined;
let showingModel = false;
function previewTile(pointer: Point) {
  const point = placementOrigin(game.planKind, pointer, game.planFacing);
  if (showingModel && !distance(point, game.preview)) return;
  game.preview = point;
  refreshPlan(true);
}
tiles.addEventListener("click", (event) => {
  if (gameEnded() || trader.inTown) return;
  const point = pointForTile(event.target);
  if (!point) return;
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
  }
}
const planTip = element("plan-tip");
let pointer: { x: number; y: number } | undefined;
let hoveredPoint: Point | undefined;
// The walk preview and right-click walks stay off whenever the settler cannot take a walk order.
function walkOrdersAllowed() {
  return !(
    game.planning ||
    gameEnded() ||
    trader.inTown ||
    (haul && !haul.paused && !haul.finished)
  );
}
// Repaint only when the hovered tile changes, not on every pointer move.
function hoverTile(point?: Point) {
  const next = point && walkOrdersAllowed() ? point : undefined;
  if (next === hoveredPoint || (next && hoveredPoint && !distance(next, hoveredPoint))) return;
  hoveredPoint = next;
  scene3d.setHover(next);
}
function walkTip(point: Point): [string, boolean] {
  const { minutes } = game.walkJob(point);
  if (!minutes) return ["Settler is here", false];
  return minutes > game.daylight
    ? [`${minutes} min walk · Not enough daylight`, true]
    : [`${minutes} min walk`, false];
}
// Beside the pointer: in placement, why a plan can or cannot go here (field notes keep the
// full list); otherwise the walk to the hovered tile.
function showPointerTip() {
  const planTipShown = game.planning && showingModel;
  planTip.hidden = !pointer || !(planTipShown || hoveredPoint);
  if (!pointer || planTip.hidden) return;
  if (planTipShown) {
    const blocked = obstructions(game, game.preview, planSize(game.planKind, game.planFacing));
    planTip.dataset.tile = coordinate(game.preview);
    planTip.dataset.blocked = blocked.join(" / ");
    const status =
      blockedSummary(blocked) || (placeButton?.disabled ? "Not available now" : "Click to place");
    planTip.textContent = `Origin ${planTip.dataset.tile} · ${status}`;
    planTip.classList.toggle("blocked", !!placeButton?.disabled);
  } else if (hoveredPoint) {
    const [text, blocked] = walkTip(hoveredPoint);
    planTip.dataset.tile = coordinate(hoveredPoint);
    planTip.dataset.blocked = "";
    const stock = game.plot(hoveredPoint).stock;
    const supplies = quantity(stock) ? ` · ${stockLabel(stock)}` : "";
    planTip.textContent = `${planTip.dataset.tile} · ${text}${supplies}`;
    planTip.classList.toggle("blocked", blocked);
  }
  const bounds = element("terrain").getBoundingClientRect();
  planTip.style.left = `${pointer.x - bounds.left + 16}px`;
  planTip.style.top = `${pointer.y - bounds.top + 18}px`;
}
function pointerOver(point: Point | undefined, clientX: number, clientY: number) {
  pointer = { x: clientX, y: clientY };
  if (game.planning) {
    if (point) previewTile(point);
    else hidePointerModel();
  } else hoverTile(point);
  showPointerTip();
}
tiles.addEventListener("focusin", (event) => {
  const point = pointForTile(event.target);
  // The scene draws a ring for keyboard focus on the hidden tile buttons.
  if (event.target instanceof HTMLElement && event.target.matches(":focus-visible"))
    scene3d.setFocus(point);
  if (game.planning && point) previewTile(point);
});
tiles.addEventListener("focusout", () => scene3d.setFocus());
function pointerLeft() {
  pointer = undefined;
  hidePointerModel();
  hoverTile();
  showPointerTip();
}
async function takeAction(job: Job) {
  const warning = campaign.restWarning(job);
  if (warning && !(await confirmDaylight(`${job.label} takes ${job.minutes} min.`, warning)))
    return false;
  game.commit(job);
  return true;
}

function workDaylight() {
  return campaign.workDaylight;
}

// Every job the actions panel offers for the selected tile.
function tileJobs() {
  const p = game.selected,
    plot = game.plot(p),
    here = !distance(game.position, p);
  const budget = workDaylight();
  const jobs = game.jobs(budget);
  if (here)
    jobs.push(
      ...gardenJobs(game, spring),
      ...drinkingPailJobs(game),
      ...storeDrinkingWater(game),
      ...trader.jobs(),
    );
  if (here && plot.site && plot.site.kind !== "Garden")
    jobs.push(...buildingJobs(plot.site, game.load, budget));
  return jobs;
}
// A right-click walks the settler to the tile. When only one job there can be done now, such as
// picking up a stone pile or felling a tree, the settler does it too. Setting down the load and
// making or breaking camp are not jobs on the tile, so they do not count.
async function moveTo(p: Point) {
  if (!walkOrdersAllowed()) return;
  const walk = game.walkJob(p);
  if (walk.minutes > game.daylight) {
    game.message = "Not enough daylight to walk there";
    render();
    return;
  }
  if (walk.minutes && !(await takeAction(walk))) return;
  game.selected = { ...p };
  const doable = tileJobs().filter(
    (job) =>
      job.kind !== "set-down" &&
      !campKinds.has(job.kind) &&
      job.enabled !== false &&
      job.minutes <= game.daylight,
  );
  // Drawing water on the stream bank is incidental there, so it does not stop a right-click
  // doing the tile's own job, such as felling a tree that grows on the bank.
  const own = doable.filter((job) => job.rightClick !== "when-standing-here");
  const choice = own.length ? own : doable;
  if (choice.length === 1) {
    const job = choice[0];
    // On arrival at camp, let the player choose how to spend the last minute.
    const endsDayOnArrival = walk.minutes > 0 && game.shelter && job.minutes === game.daylight;
    if (
      !endsDayOnArrival &&
      job.rightClick !== "never" &&
      (!walk.minutes || job.rightClick !== "when-standing-here")
    )
      await takeAction(job);
  }
  const cabin = game.cabins.find((c) => c.contains(p) && !c.complete);
  if (cabin) guidedCabin = cabin;
  render();
}
function siteName(p: Point) {
  if (!distance(p, road)) return "Town road";
  if (!distance(p, trapline)) return trader.trapChecked ? "Trapline" : "Trapline · Fur available";
  return clearing(p) ? "Clearing" : "Forest floor";
}
element("build").onclick = () => {
  if (haul && !haul.finished) {
    haul.paused = true;
    stopTimer();
  }
  game.planning = !game.planning;
  // Reopen on the last building chosen when it is available.
  if (game.planning && (!buildKinds.includes(game.planKind) || cardReason(game.planKind, game)))
    game.planKind = "Cabin";
  render();
};
function renderMenu() {
  element("build").textContent = "Build menu";
  const menu = element("plan-menu");
  menu.hidden = !game.planning;
  menu.replaceChildren();
  if (!game.planning) return;
  menu.dataset.origin = coordinate(game.preview);
  menu.dataset.blocked = "";
  const place = singleTileBuildMenu(menu, game, render, takeAction);
  if (place) return place;
  const h = document.createElement("h2");
  h.textContent = "Cabin & stone hearth";
  menu.append(h);
  paragraph(menu, "Shelter for the night. The hearth burns split firewood.");
  const recipe = recipeFor(game.rules);
  // Realistic cabins take weeks, so their recipe gives the hours of work too.
  const hours =
    game.rules === "realistic" ? ` · ${Math.round(cabinMinutes(game.rules) / 60)} h of work` : "";
  paragraph(menu, `Recipe · ${recipe.logs} logs, ${recipe.stone} stone${hours}`);
  paragraph(menu, `Held · ${stockLabel(game.load)}`);
  paragraph(
    menu,
    `Shortfall · ${Math.max(0, recipe.logs - game.load.logs)} logs, ${Math.max(0, recipe.stone - game.load.stone)} stone`,
  );
  paragraph(menu, "Point where the cabin door should stand.");
  const size = planSize("Cabin", game.planFacing);
  paragraph(
    menu,
    `Footprint · ${size.width} × ${size.height} tiles · Door faces ${game.planFacing}`,
  );
  button(menu, "Rotate", rotatePlan, false, {
    detail: `Turn the door to face ${game.planFacing === "south" ? "east" : "south"} · R`,
  });
  const blocked = obstructions(game, game.preview, size);
  menu.dataset.blocked = blocked.join(" / ");
  const clearingSite =
    haul instanceof ClearArea &&
    !haul.finished &&
    !distance(game.preview, haul.origin) &&
    haul.facing === game.planFacing;
  paragraph(
    menu,
    blockedSummary(blocked) || (clearingSite ? "Clearing order in progress" : "Footprint clear"),
  );
  if (!clearingSite && clearable(game, game.preview, size)) {
    const storage = game.storage ?? nearestStorage(game, game.preview, size);
    if (storage) {
      paragraph(
        menu,
        game.storage
          ? "Cleared timber and stone go to the storage area."
          : "Cleared timber and stone go to the nearest open ground, which becomes the storage area.",
      );
      button(menu, "Reserve and clear", () => {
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
  scene3d.setPreview(allowed, showModel);
}
function forageNote(tile: Point) {
  const days = forageWait(game, tile, campaign.season === "Autumn" ? spring.day : undefined);
  if (days === undefined) return;
  return days === 0
    ? "Mushroom patch · Ready to forage"
    : `Mushroom patch · Regrows in ${days} day${days === 1 ? "" : "s"}`;
}
function refreshPlan(showModel: boolean) {
  placeButton = renderMenu();
  showingModel = !!placeButton && showModel;
  setPreview(placeButton && !placeButton.disabled, showingModel);
  for (const [i, cell] of cells.entries()) {
    const tile = plotTiles[i];
    const reason =
      game.planning && withinFootprint(game.preview, tile, planSize(game.planKind, game.planFacing))
        ? obstructionAt(game, tile)
        : undefined;
    if (reason) cell.setAttribute("aria-description", `${reason} blocks this footprint`);
    else if (!distance(tile, trapline))
      cell.setAttribute(
        "aria-description",
        trader.trapChecked ? "Trapline checked today" : "Trapline · Fur available",
      );
    else {
      const note = forageNote(tile);
      if (note) cell.setAttribute("aria-description", note);
      else cell.removeAttribute("aria-description");
    }
  }
}
function haltHaul() {
  stopTimer();
  haul = undefined;
}
function restFromWork() {
  eveningWarning = undefined;
  eveningOverride = undefined;
  if (haul instanceof ClearArea || haul instanceof WorkUntilDone) {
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
    gameEnded() ||
    trader.inTown ||
    !!(haul && !haul.finished) ||
    (cabin.complete && !cabin.contains(game.selected));
  if (!cabin || guide.hidden) return;
  element("cabin-stage").dataset.origin = coordinate(cabin.origin);
  // Once the stage has its materials and a clear site, count its hours done against needed.
  const work = cabin.stageSupplied && siteCleared(game, cabin) ? ` · ${cabin.stageWork}` : "";
  element("cabin-stage").textContent =
    `Cabin · ${cabin.complete ? "Complete" : `Stage ${cabin.stage + 1} of ${cabinStageCount}${work}`}`;
  element("cabin-heading").textContent = cabin.nextStage?.label ?? "Cabin complete";
  if (!siteCleared(game, cabin)) {
    // A blueprint reserved over trees, rock or gravel waits for its clearing order.
    const storage = game.storage ?? nearestStorage(game, cabin.origin, cabin.size);
    element("cabin-instruction").textContent =
      "Fell and buck the trees, clear the stumps, break the rock and gather the gravel on the footprint before the sills can go down.";
    cabinControls.hidden = !storage;
    if (!storage) return;
    const label = "Clear site";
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
  const { note, job } = nextCabinStep(game, cabin, workDaylight());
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
  cabinNext.onclick = async () => {
    if (!(await takeAction(job))) return;
    game.selected = { ...game.position };
    render();
  };
}
// The top bar shows the date, the hour and the daylight left before the date's sunset. Night
// watches run three hours each from sunset; the night panel then relabels the daylight line.
function renderClock() {
  const today = dateOf(almanac, spring.day);
  const hour = timeOfDay(today, game.daylight);
  element("clock-date").textContent = dateLabel(today);
  element("time-of-day").textContent = clockTime(hour);
  element("time-of-day").dataset.minutes = String(((hour % 1440) + 1440) % 1440);
  element("clock").textContent =
    `${Math.floor(game.daylight / 60)}h ${String(game.daylight % 60).padStart(2, "0")}m`;
  renderDaylight(game.daylight, daylightOn(almanac, spring.day), !game.daylight ? "dark" : "day");
}
// Work orders that put in each day's work until a task is done: the next stage of an
// unfinished cabin on a cleared site, and clearing a stump.
function workOrderOffers(actions: HTMLElement, p: Point) {
  const start = (order: WorkUntilDone) => () => {
    haul = order;
    startHaul();
  };
  const cabin = game.cabins.find((c) => c.contains(p) && !c.complete);
  const stage = cabin?.nextStage;
  if (cabin && stage && siteCleared(game, cabin))
    button(actions, "Work on cabin until stage done", start(new BuildStage(cabin)), false, {
      detail: `${stage.label} · ${cabin.stageWork} worked`,
    });
  const plot = game.plot(p);
  const task = timberTask(plot);
  if (task && plot.timber === "Stump")
    button(
      actions,
      `Work until done · ${task.label}`,
      start(new TimberWork({ ...p }, plot.timber)),
      false,
      { detail: `${hoursDone(plot.worked ?? 0, task.total)} worked` },
    );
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
  if (!game.daylight && !gameEnded()) {
    restFromWork();
    campaign.rest();
    // A clearing order that ran to dusk keeps its place for the new day.
    if (haul instanceof ClearArea && !haul.finished && !gameEnded())
      game.message = "Dusk paused the clearing. Choose Resume clearing to go on.";
  }
  if (gameEnded()) haltHaul();
  element("build").hidden = gameEnded();
  element("field-notes").hidden = gameEnded();
  element("find-road").hidden = trader.inTown || game.planning || !game.daylight || gameEnded();
  element("storage-key").hidden = !game.storage;
  element("walk-controls").hidden = game.planning;
  element("placement-controls").hidden = !game.planning;
  element("build").setAttribute("aria-expanded", String(game.planning));
  renderBuildBar(game, buildKinds);
  element("placing-kind").textContent = game.planKind;
  refreshPlan(game.planning);
  renderHaul();
  renderCabinGuide();
  const p = game.selected,
    plot = game.plot(p);
  element("tile-title").textContent = siteName(p);
  element("tile-title").dataset.tile = coordinate(p);
  const info = element("inspect");
  info.replaceChildren();
  const patch = forageNote(p);
  if (patch) paragraph(info, patch);
  if (!distance(p, road))
    paragraph(
      info,
      distance(game.position, road)
        ? "Choose Walk here to reach the road, then Walk to town to visit the merchant."
        : "Choose Walk to town to visit the merchant.",
    );
  const atStorage = game.storage && !distance(p, game.storage);
  if (atStorage) paragraph(info, "Storage area");
  if (streamBank(p)) paragraph(info, "Stream bank · Fill a water container here.");
  if (plot.site?.kind === "Garden") {
    paragraph(info, "Garden");
    for (const note of gardenNotes(plot.site, spring)) paragraph(info, note);
  }
  const plan = game.cabins.find((c) => c.contains(p));
  if (plot.site && plot.site.kind !== "Garden")
    for (const note of buildingNotes(plot.site, game.load)) paragraph(info, note);
  if (plan) {
    paragraph(info, plan.progress);
    // A realistic stage takes days, so its hours show from the start.
    if ((plan.worked || plan.rules === "realistic") && plan.nextStage)
      paragraph(info, `${plan.nextStage.label} · ${plan.stageWork} worked`);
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
  if (game.tent.contains(p)) {
    paragraph(info, "Tent pitched");
    const fire = game.tent.campfire;
    paragraph(
      info,
      fire ? `Campfire · ${fire.fuel} firewood · ${fire.lit ? "Lit" : "Unlit"}` : "No campfire",
    );
  } else if (!game.tent.pitched && !distance(p, game.position))
    paragraph(info, "Tent · Packed, ready to pitch on open ground");
  const ground = plot.rawStone
    ? `Raw rock · Yields ${plot.rawStone} stone with a pickaxe`
    : plot.timber
      ? timberName(plot.timber)
      : "Grassland";
  paragraph(info, ground);
  if (plot.looseStone)
    paragraph(
      info,
      `Gravel bar · ${plot.looseStone} loose stone to gather, ${gravel.minutes} min each`,
    );
  const timberWork = timberTask(plot);
  if (timberWork && plot.worked)
    paragraph(info, `${timberWork.label} · ${hoursDone(plot.worked, timberWork.total)} worked`);
  if (quantity(plot.stock)) {
    const groundStock = document.createElement("p");
    groundStock.append("On the ground · ", illustratedStock(plot.stock));
    info.append(groundStock);
  }
  const steps = distance(game.position, p);
  paragraph(
    info,
    steps
      ? `${steps} tiles away · ${game.pace} min per step`
      : `Settler is here · ${game.pace} min per step`,
  );
  const actions = element("actions");
  actions.replaceChildren();
  // The storage area takes cleared timber and stone from building sites.
  if (
    !game.planning &&
    !plot.timber &&
    !plot.rawStone &&
    !fixedObstruction(game, p) &&
    (!haul || haul.finished || (haul.paused && !(haul instanceof ClearArea)))
  ) {
    button(actions, game.storage ? "Move storage area here" : "Mark storage area", () => {
      game.storage = { ...p };
      if (haul instanceof ClearArea) haltHaul();
      game.message = "Storage area marked.";
      render();
    });
  }
  const jobs = tileJobs();
  // Provisioning is an explicit choice and does not change a tile's right-click action.
  if (!steps && !trader.inTown) {
    const forage = campaign.season === "Autumn" && forageForFood(game, spring.day);
    if (forage) jobs.push(forage);
  }
  for (const job of game.planning || (haul && !haul.paused && !haul.finished) ? [] : jobs)
    button(
      actions,
      `${job.label} · ${job.minutes} min`,
      async () => {
        if (await takeAction(job)) render();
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
          `Repeat haul · ${material} to the cabin · ${route.firstTripMinutes} min first load, ${route.repeatTripMinutes} min per repeat`,
          () => {
            haul = route;
            startHaul();
          },
          game.daylight < route.firstTripMinutes,
          {
            verb: `Repeat haul · ${material} → cabin`,
            chip: `${route.firstTripMinutes} min`,
            detail: `${route.firstTripMinutes} min first load, ${route.repeatTripMinutes} min per repeat`,
            reason: needsTime(route.firstTripMinutes, game.daylight),
          },
        );
      }
  }
  if (!game.planning && (!haul || haul.finished || haul.paused)) workOrderOffers(actions, p);
  element("load").replaceChildren(
    illustratedStock(game.load),
    ` (${quantity(game.load)}/${packCapacity(game.load)})`,
  );
  renderClock();
  renderCampaign(
    campaign,
    haul,
    render,
    () => {
      restFromWork();
      campaign.rest();
      render();
    },
    () => {
      restFromWork();
      const news = campaign.restWeek();
      if (news) game.message = news;
      render();
    },
  );
  renderCampTutorial(campaign);
  showMessage(game.message);
  const selectedIndex = plotIndex(p);
  for (const [i, cell] of cells) cell.setAttribute("aria-pressed", String(i === selectedIndex));
  sound(campaign);
  if (distance(revealed, game.position)) {
    revealed = { ...game.position };
    mapCamera.reveal(game.position);
  }
  if (!walkOrdersAllowed()) {
    hoveredPoint = undefined;
    scene3d.setHover();
  }
  showPointerTip();
  scene3d.setLook(lookOf(campaign));
  scene3d.sync(campaign.season === "Autumn" ? spring.day : undefined);
}
const panelToggle = element("panel-toggle");
element("find-road").onclick = () => {
  if (element("panel-stack").hidden) panelToggle.click();
  selectFromScene(road);
  mapCamera.reveal(road, true);
  element("tile-title").focus();
};
panelToggle.onclick = () => {
  const stack = element("panel-stack");
  stack.hidden = !stack.hidden;
  panelToggle.textContent = stack.hidden ? "Show panels" : "Hide panels";
  panelToggle.setAttribute("aria-expanded", String(!stack.hidden));
};
const directions: Record<string, Point> = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
};
window.addEventListener("keydown", async (event) => {
  // Native selects use the arrow keys to change options without walking the settler.
  if (event.target instanceof HTMLSelectElement) return;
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
  if (trader.inTown) return;
  if (gameEnded() || game.planning || (haul && !haul.paused && !haul.finished)) return;
  if (event.ctrlKey || event.altKey || event.metaKey) return;
  // WASD pans the camera, so only the arrow keys walk.
  const delta = directions[event.key];
  if (!delta) return;
  event.preventDefault();
  const p = { x: game.position.x + delta.x, y: game.position.y + delta.y };
  const walk = game.walkJob(p);
  if (land(p) && walk.minutes <= game.daylight && (await takeAction(walk))) {
    game.selected = p;
    game.message = `Walked to the ${siteName(p).toLowerCase()}`;
    render();
  }
});
mapCamera.reset();
render();
