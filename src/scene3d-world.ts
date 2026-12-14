import * as THREE from "three";
import { type Cabin, footprintTiles, obstructionAt } from "./cabin";
import { plotTiles } from "./map-grid";
import { canForageAt } from "./rations";
import { Mesh } from "./mesh";
import { geometryOf, groundMark, marks } from "./scene3d-common";
import type { DistanceDetail } from "./scene3d-distance";
import { pelt } from "./scene3d-fur";
import { blobTexture } from "./scene3d-ground";
import { lookParams, type SceneLook } from "./scene3d-look";
import {
  builtFoundationPieces,
  cabinModel3d,
  cabinPiles3d,
  campfire3d,
  detailed,
  logPile3d,
  modelLook,
  type Pose,
  pine3d,
  plotModel3d,
  rock3d,
  settlerRig,
} from "./scene3d-models";
import { tent3d } from "./scene3d-shelters";
import type { timberModels } from "./scene3d-timber";
import {
  coordinate,
  type Homestead,
  type Labour,
  type LabourKind,
  type Material,
  type Plot,
  type Point,
  type Stock,
} from "./world";

// --- Objects from game state -------------------------------------------------------------
interface Built {
  signature: string;
  object: THREE.Object3D;
  geometry?: THREE.BufferGeometry;
  levels?: { close: THREE.Mesh; dispose: () => void };
}
/** What a plot shows, in words. A change rebuilds its mesh; tests read it too. */
function plotSignature(plot: Plot) {
  const parts: string[] = [];
  if (plot.timber) parts.push(plot.timber.toLowerCase());
  if (plot.rawStone) parts.push(`rock ${plot.rawStone}`);
  if (plot.looseStone) parts.push(`gravel ${plot.looseStone}`);
  for (const [material, count] of Object.entries(plot.stock))
    if (count) parts.push(`${count} ${material}`);
  const site = plot.site;
  if (site?.kind === "Garden")
    parts.push(
      site.crop
        ? `garden ${site.crop.variety} ${site.crop.days}d${site.crop.watered ? " watered" : site.crop.moist ? " moist" : ""}`
        : "garden",
    );
  else if (site)
    parts.push(
      `${site.kind.toLowerCase()} ${site.complete ? "built" : `blueprint ${site.delivered}`}${"stored" in site && site.stored ? ` stored ${site.stored}` : ""}`,
    );
  if (site?.kind === "Pantry" && site.water) parts.push(`${site.water} stored water`);
  if (site && site.kind !== "Garden" && site.worked) parts.push(`${site.worked} minutes worked`);
  return parts.join(", ");
}
function cabinSignature(game: Homestead, cabin: Cabin, inside: boolean) {
  const { x, y } = cabin.origin;
  const parts = [`cabin ${cabin.facing} stage ${cabin.stage}`];
  if (cabin.complete && cabin.hearth.lit) parts.push("lit");
  if (inside) parts.push("cutaway");
  if (cabin.stage > 0 && cabin.worked) parts.push(cabin.stageWork);
  for (const material of ["logs", "stone"] as const)
    if (cabin.unused(material)) parts.push(`${material} piled ${cabin.unused(material)}`);
  if (!cabin.stage) {
    const pieces = builtFoundationPieces(cabin);
    if (pieces) parts.push(`foundation pieces ${pieces}`);
    const blocked = footprintTiles(cabin.origin, cabin.size).filter(
      (tile) => obstructionAt(game, tile, cabin) || game.plot(tile).stock.logs,
    );
    if (blocked.length) parts.push(`clear ${blocked.map(coordinate).join(" ")}`);
  }
  return `${coordinate({ x, y })} ${parts.join(", ")}`;
}

/** What the camp shows, as "L11 tent, campfire 2 lit", or "" while the tent is packed. */
function campSignature(game: Homestead) {
  const { pitched, campfire } = game.tent;
  if (!pitched) return "";
  const parts = ["tent"];
  if (campfire) parts.push(`campfire ${campfire.fuel}${campfire.lit ? " lit" : ""}`);
  return `${coordinate(pitched)} ${parts.join(", ")}`;
}

/** Loose stones on a gravel-bar tile, one for each left to gather, near the water's edge. */
function gravel3d(x: number, z: number, count: number, seed: number) {
  const mesh = new Mesh();
  for (let i = 0; i < count; i++) {
    const a = seed * 2.3 + i * 1.7;
    const size = 0.07 + (i % 3) * 0.015;
    rock3d(
      mesh,
      x - 0.3 + ((i * 0.37 + seed * 0.13) % 0.6),
      z + 0.12 + 0.18 * Math.sin(a),
      -0.03,
      size * 1.3,
      size * 0.7,
      size,
      seed * 29 + i,
      0x8a8a80,
    );
  }
  return mesh;
}

/** The worn paths and contact shadows the ground paints from the game. */
interface GroundState {
  update(game: Homestead, oakAt?: (tile: Point) => boolean): boolean;
}

export function startWorld3d(
  scene: THREE.Scene,
  game: Homestead,
  ground: GroundState,
  distanceDetail: DistanceDetail,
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
      old.levels?.dispose();
    }
    if (built) {
      store.set(key, built);
      pickables.add(built.object);
    } else store.delete(key);
  }

  let timber: ReturnType<typeof timberModels> | undefined;
  let autumnDay: number | undefined;
  function buildPlot(i: number, plot: Plot, raised: number, signature: string): Built {
    const x = plotTiles[i].x + 0.5,
      z = plotTiles[i].y + 0.5;
    const tile = plotTiles[i];
    const meshes = [plotModel3d(plot, x, z, raised, i + 1, false, !timber)];
    if (plot.looseStone) meshes.push(gravel3d(x, z, plot.looseStone, i + 1));
    if (canForageAt(game, tile, autumnDay)) {
      const cluster = new Mesh();
      for (const [dx, dz, r] of [
        [-0.29, 0.23, 0.071],
        [-0.16, 0.31, 0.054],
        [-0.36, 0.34, 0.042],
        [-0.24, 0.39, 0.032],
      ]) {
        cluster.round(0xffe6ad, x + dx, z + dz, 0, r * 0.29, r * 0.21, r);
        cluster.round(0xffce78, x + dx, z + dz, r * 0.84, r * 0.85, r, r * 0.18);
        cluster.round(0xc75c24, x + dx, z + dz, r, r, r * 0.55, r * 0.57);
        cluster.round(0xed9441, x + dx, z + dz, r * 1.57, r * 0.55, r * 0.23, r * 0.09);
      }
      meshes.push(cluster);
    }
    const geometry = geometryOf(meshes);
    const group = new THREE.Group();
    if (geometry.attributes.position.count) group.add(detailed(geometry));
    if (plot.stock.fur) {
      const hide = pelt("ground");
      hide.position.set(x + 0.3, raised, z + 0.26);
      if (plot.site?.kind === "Pantry") {
        // Fold the sides inward along the clear strip in front of the pantry.
        hide.rotation.y = Math.PI / 2;
        hide.scale.x = 0.5;
        hide.position.set(x + 0.27, raised, z + 0.425);
      }
      hide.traverse((node) => {
        node.userData.tile = tile;
      });
      group.add(hide);
    }
    const tree = plot.timber && timber?.model(tile, plot.timber);
    if (tree) group.add(tree);
    const pine = plot.timber === "Tree" && (!tree || tree.userData.species === "pine");
    let levels: Built["levels"];
    if (pine || plot.stock.logs) {
      function model(detail: "full" | "middle" | "far") {
        const distant = detail !== "full";
        const logs = new Mesh();
        logPile3d(logs, x, z, raised, plot.stock.logs, (i + 1) * 13, false, distant);
        const parts = [logs];
        if (pine) parts.push(pine3d(x, z + 0.22, i, detail, !tree));
        const mesh = detailed(geometryOf(parts));
        mesh.userData.tile = tile;
        return mesh;
      }
      const close = model("full");
      const models = [close, model("middle")];
      if (pine) models.push(model("far"));
      for (const mesh of models) mesh.visible = mesh === close;
      group.add(...models);
      const untrack = distanceDetail.trackLevels(
        new THREE.Vector3(x, pine ? 0.6 : raised, z),
        pine,
        (level) => {
          for (const mesh of models) mesh.visible = mesh === models[level];
        },
      );
      levels = {
        close,
        dispose() {
          untrack();
          for (const mesh of models) mesh.geometry.dispose();
        },
      };
    }
    const site = plot.site;
    if (site && site.kind !== "Garden" && !site.complete)
      group.add(
        groundMark(x - 0.4, z - 0.38, 0.8, 0.76, marks.blueprintFill, marks.blueprintEdge, 0.04),
      );
    return { signature, object: group, geometry, levels };
  }

  function buildCabin(cabin: Cabin, inside: boolean, signature: string): Built {
    const group = new THREE.Group();
    const { x, y } = cabin.origin;
    const { width, height } = cabin.size;
    const meshes = builtFoundationPieces(cabin) ? [cabinModel3d(cabin, inside)] : [];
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

  // The camp stays among the pickables, hidden while the tent is packed, so picking skips it.
  const camp: Built = { signature: "", object: new THREE.Group() };
  camp.object.visible = false;
  pickables.add(camp.object);
  function syncCamp() {
    const signature = campSignature(game);
    if (camp.signature === signature) return;
    camp.signature = signature;
    camp.object.clear();
    camp.geometry?.dispose();
    camp.geometry = undefined;
    const { pitched, campfire } = game.tent;
    camp.object.visible = !!pitched;
    if (!pitched) return;
    const x = pitched.x + 0.5,
      z = pitched.y + 0.5;
    const meshes = [tent3d(x, z)];
    if (campfire)
      meshes.push(campfire3d(x, z, campfire.fuel, campfire.lit, pitched.x * 31 + pitched.y));
    camp.geometry = geometryOf(meshes);
    const body = detailed(camp.geometry);
    body.userData.tile = { ...pitched };
    camp.object.add(body);
  }

  // The settler walks, carries and works; a soft shadow keeps the figure on the ground.
  const figure = new THREE.Group();
  // Face into the clearing so the starting view shows the pack and its hanging pot.
  figure.rotation.y = -Math.PI * 0.75;
  const rig = settlerRig();
  distanceDetail.track(figure.position, rig.setDistant);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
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
  function workPose(kind: LabourKind | undefined): Pose {
    switch (kind) {
      case "fell":
        return "chop";
      // Limbing and bucking swings the axe like splitting does.
      case "buck":
        return "split";
      case "pitch-tent":
      case "strike-tent":
      case "build-campfire":
        return "build";
      case "sow":
      case "harvest":
        return "garden";
      case "split":
      case "dig":
      case "mine":
      case "build":
      case "water":
        return kind;
      default:
        return "lift";
    }
  }
  let work: { pose: Pose; t: number; transferLog?: boolean } | undefined;
  const workSeconds = 0.9;
  function labour({ kind }: Labour) {
    // Arriving in town happens off the map, so the settler does not work.
    if (reduced.matches || kind === "walk" || kind === "market") {
      work = undefined;
      return;
    }
    work = { pose: workPose(kind), t: 0 };
  }
  // Gameplay commits immediately. Exchange the two visual inventories together
  // at hand contact, including when another order interrupts the gesture.
  type Inventory = { plot: Plot; stock: Stock; load: Stock };
  let previous: Inventory | undefined, pending: Inventory | undefined;
  function transfer() {
    const plot = game.plot(game.position),
      before = previous;
    const kinds = Object.keys(game.load) as Material[];
    if (before?.plot !== plot || reduced.matches) pending = undefined;
    else if (kinds.some((k) => before.load[k] !== game.load[k])) {
      pending = kinds.some(
        (k) =>
          before.load[k] !== game.load[k] &&
          before.load[k] - game.load[k] === plot.stock[k] - before.stock[k],
      )
        ? before
        : undefined;
      if (pending) {
        work = { pose: "lift", t: 0, transferLog: !!(before.load.logs || game.load.logs) };
      }
    }
    previous = { plot, stock: { ...plot.stock }, load: { ...game.load } };
  }
  const carriedItem = () =>
    (Object.keys(game.load) as Material[]).find((material) => game.load[material] > 0);
  let pose: Pose = "idle";
  const figureGoal = new THREE.Vector3();
  let placed = false;
  let stride = 0;

  const storage = groundMark(0, 0, 1, 1, marks.storageFill, marks.storageEdge, 0.07, 0.011);
  const selected = groundMark(0, 0, 1, 1, undefined, marks.selected, 0.05, 0.016);
  const hover = groundMark(0, 0, 1, 1, marks.hoverFill, marks.hoverEdge, 0.06, 0.018);
  const focus = groundMark(0, 0, 1, 1, undefined, marks.focus, 0.09, 0.02);
  for (const mark of [storage, selected, hover, focus]) {
    mark.visible = false;
    scene.add(mark);
  }

  /** Bring the scene in line with the game. Rebuilds only the plots and cabins that changed. */
  function sync() {
    transfer();
    const stagedCabinAt = (tile: Point) => game.cabins.find((c) => c.stage && c.contains(tile));
    for (const [i, current] of game.plots.entries()) {
      const plot = pending?.plot === current ? { ...current, stock: pending.stock } : current;
      const tile = plotTiles[i];
      const cabin = stagedCabinAt(tile);
      // Under a roof the floor's contents stay hidden unless the settler is inside.
      const hidden = cabin?.roofed && !cabin.contains(game.position);
      const words = hidden
        ? ""
        : [plotSignature(plot), canForageAt(game, tile, autumnDay) ? "mushrooms" : ""]
            .filter(Boolean)
            .join(", ");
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
    syncCamp();

    rig.setLoad(pending?.load ?? game.load);
    ground.update(game, timber?.oakAt);
    const floor = stagedCabinAt(game.position) ? 0.13 : 0;
    // Stand in front of the structure instead of inside its walls or shaft.
    const site = game.plot(game.position).site;
    const approach = site && site.kind !== "Garden" && (site.complete || site.worked);
    figureGoal.set(game.position.x + 0.5, floor, game.position.y + (approach ? 0.88 : 0.57));
    if (!placed) {
      figure.position.copy(figureGoal);
      placed = true;
    }
    storage.visible = !!game.storage;
    if (game.storage) storage.position.set(game.storage.x, storage.position.y, game.storage.y);
    selected.visible = !game.planning;
    selected.position.set(game.selected.x, selected.position.y, game.selected.y);
  }

  /**
   * Walk the figure toward the settler's tile with a stride, or play a working pose.
   * Returns whether it is still moving.
   */
  function animate(dt: number) {
    rig.root.position.z = 0;
    footShadow.position.z = 0;
    const gap = figure.position.distanceTo(figureGoal);
    const item = carriedItem(),
      carrying = !!item,
      dragging = item === "logs";
    if (reduced.matches) work = undefined;
    if (pending && (work?.pose !== "lift" || work.t + dt / workSeconds >= 0.5)) {
      pending = undefined;
      sync();
    }
    if (gap >= 0.005) {
      const dx = figureGoal.x - figure.position.x,
        dz = figureGoal.z - figure.position.z;
      const target = dx || dz ? Math.atan2(dx, dz) : figure.rotation.y;
      const delta = target - figure.rotation.y;
      // Take the short turn across the angle wrap before stepping forward.
      const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
      const limit = dt * 12;
      figure.rotation.y += reduced.matches ? turn : THREE.MathUtils.clamp(turn, -limit, limit);
      if (!reduced.matches) {
        // Compress long journeys so the figure catches up with successive orders.
        // Ease into the final tile and bring both boots together at rest.
        const speed = Math.max(dragging ? 0.52 : 0.74, (gap - 0.65) * 4);
        const step = Math.abs(turn) > limit + 0.25 ? 0 : Math.min(gap, dt * speed);
        figure.position.lerp(figureGoal, step / gap);
        pose = dragging ? "drag" : carrying ? "carry" : "walk";
        stride = step ? Math.min(1, stride + step / 0.12, (gap - step) / 0.14) : 0;
        rig.pose(pose, 0, stride, step);
        return true;
      }
    }
    stride = 0;
    figure.position.copy(figureGoal);
    if (work) {
      work.t += dt / workSeconds;
      if (work.t < 1) {
        pose = work.pose;
        if (pose !== "lift") {
          // Stand south of the work surface, facing the centre of the plot.
          figure.rotation.y = Math.PI;
          const approach = Math.min(1, work.t * 9, (1 - work.t) * 9);
          const offset = (figure.position.z - game.position.y - 0.91) * approach;
          rig.root.position.z = footShadow.position.z = offset;
        }
        rig.pose(pose, work.t, 0, 0, 0, work.transferLog);
        return true;
      }
      work = undefined;
    }
    const rest: Pose = dragging ? "drag" : carrying ? "carry" : "idle";
    const changed = pose !== rest;
    pose = rest;
    // Idle breathing uses the existing ambient redraw, including when water freezes.
    rig.pose(pose, 0, 0, 0, reduced.matches ? 0 : performance.now() / 1000);
    return changed;
  }

  function setHover(tile?: Point) {
    hover.visible = !!tile;
    if (tile) hover.position.set(tile.x, hover.position.y, tile.y);
  }
  function setFocus(tile?: Point) {
    focus.visible = !!tile;
    if (tile) focus.position.set(tile.x, focus.position.y, tile.y);
  }

  /** Each plot and cabin the scene shows, as "F6 tree" or "P9 cabin south stage 2". */
  function objects() {
    const list: string[] = [];
    for (const [i, { signature }] of plots) list.push(`${coordinate(plotTiles[i])} ${signature}`);
    for (const { signature } of cabins.values()) list.push(signature);
    if (camp.signature) list.push(camp.signature);
    list.push(`${coordinate(game.position)} settler`);
    if (rig.root.getObjectByName("worn tool pack")?.visible)
      list.push(`${coordinate(game.position)} worn tool pack`);
    return list.sort();
  }

  /** Snow settles on roofs, logs, rocks and pines; rain and cold change their colour. */
  function setLook(look: SceneLook) {
    timber?.setLook(look);
    const params = lookParams(look);
    modelLook.modelSnow.value = params.snow;
    modelLook.modelWet.value = params.wet;
    modelLook.modelCold.value = params.cold;
  }

  return {
    setTimber(models: ReturnType<typeof timberModels>, look: SceneLook) {
      timber = models;
      timber.setLook(look);
      for (const [i, built] of plots) if (game.plots[i].timber) built.signature = "";
      sync();
    },
    fallingOak(index: number) {
      const tree = timber?.model(plotTiles[index], "Tree");
      return tree?.userData.species === "oak" ? tree : undefined;
    },
    distant: () =>
      [...plots]
        .filter(([, built]) => built.levels?.close.visible === false)
        .map(([i]) => coordinate(plotTiles[i])),
    plotObject: (index: number) => plots.get(index)?.object,
    cabinObject: (cabin: Cabin) => cabins.get(game.cabins.indexOf(cabin))?.object,
    cabinVertexCount: (index: number) =>
      cabins.get(index)?.geometry?.getAttribute("position").count ?? 0,
    setLook,
    pickables,
    labour,
    sync(day?: number) {
      autumnDay = day;
      sync();
    },
    animate,
    setHover,
    setFocus,
    objects,
    /** Current presentation pose for tests. */
    pose: () => pose,
    figure: () => ({
      heading: figure.rotation.y,
      x: figure.position.x,
      z: figure.position.z,
      glance: rig.root.getObjectByName("head")?.rotation.y,
    }),
  };
}
