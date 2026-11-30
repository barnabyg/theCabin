import * as THREE from "three";
import { type Cabin, footprintTiles, obstructionAt } from "./cabin";
import { geometryOf, groundMark, marks } from "./scene3d-common";
import { blobTexture } from "./scene3d-ground";
import { lookParams, type SceneLook } from "./scene3d-look";
import {
  cabinModel3d,
  cabinPiles3d,
  detailed,
  modelLook,
  type Pose,
  pine3d,
  plotModel3d,
  settlerRig,
  type TreeDetail,
} from "./scene3d-models";
import {
  COLS,
  coordinate,
  type Homestead,
  LAND_ROWS,
  type Material,
  type Plot,
  type Point,
  walkRoute,
} from "./world";

// Every object from game state, built from the game's own Mesh models.

// --- Objects from game state -------------------------------------------------------------
interface Built {
  signature: string;
  object: THREE.Object3D;
  geometry?: THREE.BufferGeometry;
}
/** What a plot shows, in words. A change rebuilds its mesh; tests read it too. */
function plotSignature(plot: Plot) {
  const parts: string[] = [];
  if (plot.timber) parts.push(plot.timber.toLowerCase());
  if (plot.rawStone) parts.push(`rock ${plot.rawStone}`);
  for (const material of ["logs", "stone", "firewood"] as const)
    if (plot.stock[material]) parts.push(`${plot.stock[material]} ${material}`);
  const site = plot.site;
  if (site?.kind === "Garden")
    parts.push(
      site.crop ? `garden ${site.crop.days}d${site.crop.watered ? " watered" : ""}` : "garden",
    );
  else if (site)
    parts.push(
      `${site.kind.toLowerCase()} ${site.complete ? "built" : `blueprint ${site.delivered}`}${"stored" in site && site.stored ? ` stored ${site.stored}` : ""}`,
    );
  return parts.join(", ");
}
function cabinSignature(game: Homestead, cabin: Cabin, inside: boolean) {
  const { x, y } = cabin.origin;
  const parts = [`cabin ${cabin.facing} stage ${cabin.stage}`];
  if (cabin.complete && cabin.hearth.lit) parts.push("lit");
  if (inside) parts.push("cutaway");
  for (const material of ["logs", "stone"] as const)
    if (cabin.unused(material)) parts.push(`${material} piled ${cabin.unused(material)}`);
  if (!cabin.stage) {
    const blocked = footprintTiles(cabin.origin, cabin.size).filter(
      (tile) => obstructionAt(game, tile, cabin) || game.plot(tile).stock.logs,
    );
    if (blocked.length) parts.push(`clear ${blocked.map(coordinate).join(" ")}`);
  }
  return `${coordinate({ x, y })} ${parts.join(", ")}`;
}

/** The worn paths and contact shadows the ground paints from the game. */
interface GroundState {
  update(game: Homestead): boolean;
}

export function startWorld3d(
  scene: THREE.Scene,
  game: Homestead,
  ground?: GroundState,
  /** Software WebGL draws the clearing's pines lighter, as it does the forest. */
  trees: TreeDetail = "full",
) {
  // Objects the pointer can pick. Each carries the tile it selects, if it is not the ground.
  const pickables = new THREE.Group();
  scene.add(pickables);
  const plots = new Map<number, Built>();
  const cabins = new Map<number, Built>();

  function replace(store: Map<number, Built>, key: number, built?: Built) {
    const old = store.get(key);
    if (old) {
      pickables.remove(old.object);
      old.geometry?.dispose();
    }
    if (built) {
      store.set(key, built);
      pickables.add(built.object);
    } else store.delete(key);
  }

  function buildPlot(i: number, plot: Plot, raised: number, signature: string): Built {
    const x = (i % COLS) + 0.5,
      z = Math.floor(i / COLS) + 0.5;
    const meshes = [plotModel3d(plot, x, z, raised, i + 1)];
    if (plot.timber === "Tree") meshes.push(pine3d(x, z + 0.22, i, trees));
    const geometry = geometryOf(meshes);
    const group = new THREE.Group();
    const body = detailed(geometry);
    group.add(body);
    // Trees select their own tile wherever the crown hangs.
    if (plot.timber === "Tree") body.userData.tile = { x: x - 0.5, y: z - 0.5 };
    const site = plot.site;
    if (site && site.kind !== "Garden" && !site.complete)
      group.add(
        groundMark(x - 0.4, z - 0.38, 0.8, 0.76, marks.blueprintFill, marks.blueprintEdge, 0.04),
      );
    return { signature, object: group, geometry };
  }

  function buildCabin(cabin: Cabin, inside: boolean, signature: string): Built {
    const group = new THREE.Group();
    const { x, y } = cabin.origin;
    const { width, height } = cabin.size;
    const meshes = cabin.stage ? [cabinModel3d(cabin, inside)] : [];
    if (cabin.unused("logs") || cabin.unused("stone")) meshes.push(cabinPiles3d(cabin));
    const geometry = meshes.length ? geometryOf(meshes) : undefined;
    if (geometry) group.add(detailed(geometry));
    if (!cabin.stage) {
      group.add(groundMark(x, y, width, height, marks.blueprintFill, marks.blueprintEdge, 0.06));
      for (const tile of footprintTiles(cabin.origin, cabin.size))
        if (obstructionAt(game, tile, cabin) || game.plot(tile).stock.logs)
          group.add(
            groundMark(
              tile.x + 0.08,
              tile.y + 0.08,
              0.84,
              0.84,
              marks.toClear,
              marks.blueprintEdge,
              0.03,
              0.014,
            ),
          );
    }
    return { signature, object: group, geometry };
  }

  // The settler walks, carries and works; a soft shadow keeps the figure on the ground.
  const figure = new THREE.Group();
  const rig = settlerRig();
  figure.add(rig.root);
  const footShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.42, 0.42).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      alphaMap: blobTexture(),
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
  );
  footShadow.position.y = 0.004;
  footShadow.raycast = () => {};
  figure.add(footShadow);
  pickables.add(figure);
  // A job done where the settler stands plays a short working pose.
  let work: { pose: Pose; t: number } | undefined;
  let lastTile: Point | undefined;
  let lastWords = "";
  const workSeconds = 0.9;
  function noticeWork() {
    const p = game.position;
    const words = plotSignature(game.plot(p));
    if (lastTile && lastTile.x === p.x && lastTile.y === p.y && words !== lastWords) {
      const firewood = (s: string) => Number(/(\d+) firewood/.exec(s)?.[1] ?? 0);
      const chop =
        (lastWords.includes("tree") && !words.includes("tree")) ||
        (lastWords.includes("stump") && !words.includes("stump")) ||
        firewood(words) > firewood(lastWords) ||
        (/rock \d/.test(lastWords) &&
          lastWords.match(/rock \d/)?.[0] !== words.match(/rock \d/)?.[0]);
      work = { pose: chop ? "chop" : "lift", t: 0 };
    }
    lastTile = { ...p };
    lastWords = words;
  }
  const carriedItem = (): "logs" | "stone" | "firewood" | "water" | "sack" | undefined => {
    const held = (Object.keys(game.load) as Material[]).find((m) => game.load[m] > 0);
    if (!held) return;
    return held === "food" || held === "fur" ? "sack" : held;
  };
  let pose: Pose = "idle";
  const figureGoal = new THREE.Vector3();
  let placed = false;

  const storage = groundMark(0, 0, 1, 1, marks.storageFill, marks.storageEdge, 0.07, 0.011);
  const selected = groundMark(0, 0, 1, 1, undefined, marks.selected, 0.05, 0.016);
  const hover = groundMark(0, 0, 1, 1, marks.hoverFill, marks.hoverEdge, 0.06, 0.018);
  const focus = groundMark(0, 0, 1, 1, undefined, marks.focus, 0.09, 0.02);
  for (const mark of [storage, selected, hover, focus]) {
    mark.visible = false;
    scene.add(mark);
  }

  // The walk preview: short dashes along the route, written into a fixed buffer.
  const dashesPerStep = 3,
    maxSteps = COLS + LAND_ROWS;
  const routePositions = new Float32Array(maxSteps * dashesPerStep * 18);
  const routeGeometry = new THREE.BufferGeometry();
  routeGeometry.setAttribute("position", new THREE.BufferAttribute(routePositions, 3));
  const route = new THREE.Mesh(routeGeometry, marks.route);
  route.frustumCulled = false;
  route.renderOrder = 2;
  route.visible = false;
  scene.add(route);
  function drawRoute(tile: Point) {
    const steps = walkRoute(game.position, tile);
    let n = 0;
    const half = 0.045,
      y = 0.022;
    for (let i = 1; i < steps.length && i <= maxSteps; i++) {
      const a = steps[i - 1],
        b = steps[i];
      const dx = b.x - a.x,
        dz = b.y - a.y;
      for (let d = 0; d < dashesPerStep; d++) {
        const t0 = (d + 0.2) / dashesPerStep,
          t1 = (d + 0.65) / dashesPerStep;
        const x0 = a.x + 0.5 + dx * t0,
          z0 = a.y + 0.5 + dz * t0,
          x1 = a.x + 0.5 + dx * t1,
          z1 = a.y + 0.5 + dz * t1;
        // Widen across the direction of travel.
        const wx = -dz * half,
          wz = dx * half;
        for (const [px, pz] of [
          [x0 - wx, z0 - wz],
          [x1 - wx, z1 - wz],
          [x1 + wx, z1 + wz],
          [x0 - wx, z0 - wz],
          [x1 + wx, z1 + wz],
          [x0 + wx, z0 + wz],
        ]) {
          routePositions[n++] = px;
          routePositions[n++] = y;
          routePositions[n++] = pz;
        }
      }
    }
    routeGeometry.attributes.position.needsUpdate = true;
    routeGeometry.setDrawRange(0, n / 3);
    route.visible = n > 0;
  }

  /** Bring the scene in line with the game. Rebuilds only the plots and cabins that changed. */
  function sync() {
    const stagedCabinAt = (tile: Point) => game.cabins.find((c) => c.stage && c.contains(tile));
    for (const [i, plot] of game.plots.entries()) {
      const tile = { x: i % COLS, y: Math.floor(i / COLS) };
      const cabin = stagedCabinAt(tile);
      // Under a roof the floor's contents stay hidden unless the settler is inside.
      const hidden = cabin?.roofed && !cabin.contains(game.position);
      const words = hidden ? "" : plotSignature(plot);
      const signature = words && cabin ? `${words}, raised` : words;
      if (plots.get(i)?.signature === signature) continue;
      replace(plots, i, signature ? buildPlot(i, plot, cabin ? 0.13 : 0, signature) : undefined);
    }
    for (const [i, cabin] of game.cabins.entries()) {
      const inside = cabin.stage > 0 && cabin.contains(game.position);
      const signature = cabinSignature(game, cabin, inside);
      if (cabins.get(i)?.signature !== signature)
        replace(cabins, i, buildCabin(cabin, inside, signature));
    }
    for (const key of [...cabins.keys()]) if (key >= game.cabins.length) replace(cabins, key);

    noticeWork();
    rig.carry(carriedItem());
    ground?.update(game);
    const floor = stagedCabinAt(game.position) ? 0.13 : 0;
    figureGoal.set(game.position.x + 0.5, floor, game.position.y + 0.57);
    if (!placed) {
      figure.position.copy(figureGoal);
      placed = true;
    }
    storage.visible = !!game.storage;
    if (game.storage) storage.position.set(game.storage.x, storage.position.y, game.storage.y);
    selected.visible = !game.planning;
    selected.position.set(game.selected.x, selected.position.y, game.selected.y);
    // The route starts wherever the settler now stands.
    setHover(hovered);
  }

  /**
   * Walk the figure toward the settler's tile with a stride, or play a working pose.
   * Returns whether it is still moving.
   */
  function animate(dt: number) {
    const gap = figure.position.distanceTo(figureGoal);
    const carrying = !!carriedItem();
    if (gap >= 0.005) {
      const dx = figureGoal.x - figure.position.x,
        dz = figureGoal.z - figure.position.z;
      if (Math.abs(dx) + Math.abs(dz) > 0.01) figure.rotation.y = Math.atan2(dx, dz);
      const before = figure.position.clone();
      // A steady walking pace, easing in over the last few steps.
      const step = Math.min(gap, Math.max(dt * 2.4, gap * Math.min(1, dt * 6)));
      figure.position.addScaledVector(figureGoal.clone().sub(before).normalize(), step);
      pose = carrying ? "carry" : "walk";
      rig.pose(pose, 0, Math.min(1, step / dt / 1.5), before.distanceTo(figure.position));
      return true;
    }
    figure.position.copy(figureGoal);
    if (work) {
      work.t += dt / workSeconds;
      if (work.t < 1) {
        pose = work.pose;
        rig.pose(pose, work.t, 0, 0);
        return true;
      }
      work = undefined;
    }
    const rest: Pose = carrying ? "carry" : "idle";
    const changed = pose !== rest;
    pose = rest;
    rig.pose(pose, 0, 0, 0);
    return changed;
  }

  let hovered: Point | undefined;
  function setHover(tile?: Point) {
    hovered = tile;
    hover.visible = !!tile;
    route.visible = false;
    if (!tile) return;
    hover.position.set(tile.x, hover.position.y, tile.y);
    const { minutes } = game.walkJob(tile);
    if (minutes && minutes <= game.daylight) drawRoute(tile);
  }
  function setFocus(tile?: Point) {
    focus.visible = !!tile;
    if (tile) focus.position.set(tile.x, focus.position.y, tile.y);
  }

  /** Each plot and cabin the scene shows, as "A1 tree" or "K4 cabin south stage 2". */
  function objects() {
    const list: string[] = [];
    for (const [i, { signature }] of plots)
      list.push(`${coordinate({ x: i % COLS, y: Math.floor(i / COLS) })} ${signature}`);
    for (const { signature } of cabins.values()) list.push(signature);
    list.push(`${coordinate(game.position)} settler`);
    return list.sort();
  }

  /** Snow settles on roofs, logs, rocks and pines; rain and cold change their colour. */
  function setLook(look: SceneLook) {
    const params = lookParams(look);
    modelLook.modelSnow.value = params.snow;
    modelLook.modelWet.value = params.wet;
    modelLook.modelCold.value = params.cold;
  }

  return {
    plotObject: (index: number) => plots.get(index)?.object,
    cabinObject: (cabin: Cabin) => cabins.get(game.cabins.indexOf(cabin))?.object,
    setLook,
    pickables,
    sync,
    animate,
    setHover,
    setFocus,
    objects,
    routeVisible: () => route.visible,
    /** What the settler is doing, for tests: "walk", "carry", "chop", "lift" or "idle". */
    pose: () => pose,
  };
}
