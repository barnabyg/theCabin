import * as THREE from "three";
import { Cabin, cabinStageCount, footprintTiles, obstructionAt, planSize } from "./cabin";
import type { Mesh } from "./map-mesh";
import { geometryOf, groundMark } from "./scene3d-common";
import { cabinModel3d, siteModel3d } from "./scene3d-models";
import { coordinate, type Homestead } from "./world";

// The placement ghost: the finished building, translucent, where the plan would stand,
// tinted green when it can go there and red when it cannot, over a matching ground outline.
// Tiles that block the footprint are hatched.

const flat = (color: number, opacity: number) =>
  new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -3,
  });
const ground = {
  allowedFill: flat(0x61df92, 0.22),
  allowedEdge: flat(0xa8ffcb, 1),
  blockedFill: flat(0xd44634, 0.24),
  blockedEdge: flat(0xff9687, 1),
  obstruction: flat(0xa44223, 0.45),
  obstructionEdge: flat(0xffe5c0, 1),
};
const ghostMaterial = (color: number, emissive: number) =>
  new THREE.MeshLambertMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.72,
    color,
    emissive,
  });
const tints = {
  allowed: ghostMaterial(0xd8ffe2, 0x0c3519),
  blocked: ghostMaterial(0xffa898, 0x5a120a),
};

// Each kind and facing is modelled once at the origin and moved into place.
const models = new Map<string, THREE.BufferGeometry>();
/** The finished building of a kind, with its origin tile's north-west corner at the origin. */
export function finishedModel(kind: Homestead["planKind"], facing: Homestead["planFacing"]) {
  const key = kind === "Cabin" ? `${kind} ${facing}` : kind;
  let geometry = models.get(key);
  if (!geometry) {
    const origin = { x: 0, y: 0 };
    let mesh: Mesh;
    if (kind === "Cabin") {
      const cabin = new Cabin(origin, facing);
      cabin.stage = cabinStageCount;
      mesh = cabinModel3d(cabin, false);
    } else mesh = siteModel3d({ kind, complete: true, delivered: 0, stored: 0 }, 0.5, 0.5, 1);
    geometry = geometryOf([mesh]);
    models.set(key, geometry);
  }
  return geometry;
}

export function startGhost(scene: THREE.Scene, game: Homestead) {
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  const model = new THREE.Mesh(undefined, tints.allowed);
  model.renderOrder = 3;
  let marks: THREE.Object3D[] = [];
  let shown = "";
  let fits = false;

  /** Show the plan at `game.preview`, or hide it when `allowed` is undefined. */
  function set(allowed: boolean | undefined, showModel: boolean) {
    const kind = game.planKind,
      facing = game.planFacing,
      origin = game.preview;
    const size = planSize(kind, facing);
    const blocked = footprintTiles(origin, size).filter((tile) => obstructionAt(game, tile));
    const key = `${coordinate(origin)} ${kind} ${facing} ${allowed} ${showModel} ${blocked.map(coordinate).join(" ")}`;
    if (!game.planning || allowed === undefined) {
      group.visible = false;
      shown = "";
      return;
    }
    if (key === shown) return;
    shown = key;
    fits = allowed;
    group.visible = true;
    for (const mark of marks) group.remove(mark);
    marks = [
      groundMark(
        origin.x,
        origin.y,
        size.width,
        size.height,
        allowed ? ground.allowedFill : ground.blockedFill,
        allowed ? ground.allowedEdge : ground.blockedEdge,
        0.06,
        0.02,
      ),
      ...blocked.map((tile) =>
        groundMark(
          tile.x + 0.06,
          tile.y + 0.06,
          0.88,
          0.88,
          ground.obstruction,
          ground.obstructionEdge,
          0.035,
          0.026,
        ),
      ),
    ];
    group.add(...marks);
    model.visible = showModel;
    if (showModel) {
      model.geometry = finishedModel(kind, facing);
      model.material = allowed ? tints.allowed : tints.blocked;
      model.position.set(origin.x, 0, origin.y);
      group.add(model);
    } else group.remove(model);
  }

  /** What the ghost shows, such as "K4 Cabin south allowed", for tests. */
  function describe() {
    if (!group.visible) return "";
    const state = fits ? "allowed" : "blocked";
    const parts = [coordinate(game.preview), game.planKind];
    if (game.planKind === "Cabin") parts.push(game.planFacing);
    parts.push(model.visible ? state : `${state} outline`);
    return parts.join(" ");
  }

  return { set, describe };
}
