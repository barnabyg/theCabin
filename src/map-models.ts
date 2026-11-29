import { Cabin, footprint } from "./cabin";
import { Mesh } from "./map-mesh";
import { plans } from "./outbuilding";
import { eyeX, type Vertex } from "./map-camera";
import type { Plot, Point } from "./world";

// Every cabin is modelled facing south. An east-facing one turns a quarter about its
// origin: the model's south becomes east and its east becomes north.
export function cabinPlace(cabin: Cabin): ((v: Vertex) => Vertex) | undefined {
  if (cabin.facing !== "east") return;
  const { x: ox, y: oz } = cabin.origin;
  return ([x, height, z]) => [ox + z - oz, height, oz + footprint.width - (x - ox)];
}
/** Map a point given in the south-facing model onto this cabin as it stands. */
export function placeOnCabin(cabin: Cabin, v: Vertex): Vertex {
  return cabinPlace(cabin)?.(v) ?? v;
}
// The chimney stands in the north-east corner of the south-facing model.
const chimneyAt = (origin: Point) => ({
  x: origin.x + 0.12 + footprint.width - 0.24 - 0.6,
  z: origin.y + 0.13 + 0.2,
});
/** The middle of the chimney mouth, where smoke leaves. */
export function chimneyTop(cabin: Cabin): Vertex {
  const { x, z } = chimneyAt(cabin.origin);
  return placeOnCabin(cabin, [x + 0.19, 2.02, z + 0.17]);
}

export function pine(x: number, z: number, variation: number) {
  const mesh = new Mesh();
  const size = 0.93 + (variation % 5) * 0.045;
  mesh.round(0x805e43, x, z, 0, 0.1, 0.07, 0.42, 7);
  const greens = variation % 2 ? [0x385f50, 0x497859, 0x699064] : [0x335e51, 0x47755b, 0x5e8766];
  for (let tier = 0; tier < 3; tier++) {
    const base = (0.25 + tier * 0.28) * size;
    const tip: Vertex = [x, base + (0.58 - tier * 0.035) * size, z];
    const branches: Vertex[] = Array.from({ length: 16 }, (_, i) => {
      const angle = (i * Math.PI) / 8 + variation + tier * 0.35;
      const length = (0.45 - tier * 0.09) * size * (i % 2 ? 0.75 : 1);
      return [x + length * Math.cos(angle), base + (i % 2) * 0.11, z + length * Math.sin(angle)];
    });
    for (let i = 0; i < branches.length; i++)
      mesh.face(greens[tier], [branches[i], branches[(i + 1) % branches.length], tip]);
  }
  return mesh;
}

export function settler(x: number, z: number, floor: number) {
  const mesh = new Mesh();
  for (const dx of [-0.095, 0.025]) mesh.box(0x453d32, x + dx, z - 0.04, floor, 0.07, 0.13, 0.17);
  mesh.round(0xb75432, x, z, floor + 0.13, 0.145, 0.12, 0.24, 7);
  mesh.round(0xe3b381, x, z, floor + 0.37, 0.09, 0.09, 0.115);
  mesh.round(0x684e34, x, z, floor + 0.48, 0.16, 0.16, 0.025, 10);
  mesh.round(0x876740, x, z, floor + 0.5, 0.095, 0.075, 0.075);
  return mesh;
}

function postWall(
  mesh: Mesh,
  x: number,
  z: number,
  width: number,
  depth: number,
  height: number,
  sealed: boolean,
) {
  const alongX = width > depth;
  const length = Math.max(width, depth);
  const count = Math.ceil(length / 0.22);
  const spacing = length / count;
  if (sealed) mesh.box(0xd3bf98, x + 0.015, z + 0.015, 0.12, width - 0.03, depth - 0.03, height);
  for (let i = 0; i < count; i++) {
    const offset = i * spacing;
    mesh.box(
      i % 2 ? 0x886441 : 0x97714d,
      alongX ? x + offset : x,
      alongX ? z : z + offset,
      0.12,
      alongX ? spacing - 0.035 : width,
      alongX ? depth : spacing - 0.035,
      height,
      "log",
    );
  }
  mesh.box(0x735338, x, z, 0.12 + height, width, depth, 0.055, "log");
}

/** With `allSides`, model the door and window even where the fixed canvas camera cannot see them. */
export function cabinModel(cabin: Cabin, inside: boolean, allSides = false) {
  const mesh = new Mesh();
  const east = cabin.facing === "east";
  mesh.place = cabinPlace(cabin);
  const x = cabin.origin.x + 0.12,
    z = cabin.origin.y + 0.13;
  const w = footprint.width - 0.24,
    d = footprint.height - 0.26;
  const floor = 0.12;
  for (const dx of [0, w / 2 - 0.12, w - 0.24])
    for (const dz of [0, d - 0.24])
      mesh.box(0x9d9888, x + dx, z + dz, 0, 0.24, 0.24, 0.07, "stone");
  for (const dz of [0, d - 0.13]) mesh.box(0x77563a, x, z + dz, 0.07, w, 0.13, 0.05, "log");
  for (const dx of [0, w - 0.15])
    mesh.box(0x77563a, x + dx, z + 0.13, 0.07, 0.15, d - 0.26, 0.05, "log");
  mesh.nextLayer();
  for (let i = 0; i < 12; i++)
    mesh.box(
      i % 2 ? 0xb88755 : 0xc29665,
      x + (i * w) / 12,
      z + 0.05,
      0.08,
      w / 12 - 0.012,
      d - 0.1,
      floor - 0.08,
      "plank",
    );
  if (!cabin.walled) return mesh;
  // In cutaway the wall nearest the camera drops to the sill, the side walls to knee
  // height, and the far wall stays whole. Paint the far wall first.
  const wall = (height: number) => (inside ? height : 0.805);
  const rear = () => postWall(mesh, x, z, w, 0.15, wall(east ? 0.29 : 0.805), cabin.sealed);
  const right = () =>
    postWall(mesh, x + w - 0.15, z + 0.12, 0.15, d - 0.12, wall(east ? 0.805 : 0.29), cabin.sealed);
  mesh.nextLayer();
  if (east) right();
  else rear();
  mesh.nextLayer();
  if (east) rear();
  postWall(mesh, x, z + 0.12, 0.15, d - 0.12, wall(east ? 0.085 : 0.29), cabin.sealed);
  if (!east) right();
  const front = z + d - 0.14;
  const sill = east ? 0.29 : 0.085;
  if (cabin.sealed)
    mesh.box(0x918672, x + w * 0.37, front + 0.16, 0, w * 0.26, 0.23, 0.085, "stone");
  // Leave a doorway in the front wall and lower it in cutaway.
  if (inside) postWall(mesh, x, front, w * 0.39, 0.16, sill, cabin.sealed);
  else {
    postWall(mesh, x, front, 0.28, 0.16, 0.805, cabin.sealed);
    postWall(mesh, x + 0.65, front, w * 0.39 - 0.65, 0.16, 0.805, cabin.sealed);
    postWall(mesh, x + 0.28, front, 0.37, 0.16, 0.255, cabin.sealed);
    mesh.box(0x805d3c, x + 0.28, front, 0.75, 0.37, 0.16, 0.23, "log");
  }
  postWall(mesh, x + w * 0.61, front, w * 0.39, 0.16, inside ? sill : 0.805, cabin.sealed);
  if (!cabin.roofed) return mesh;
  const { x: chimneyX, z: chimneyZ } = chimneyAt(cabin.origin);
  mesh.nextLayer();
  if (inside) {
    // A single rear truss marks the roof stage without covering the room.
    const ridge = x + w / 2,
      far = z + 0.12;
    for (const edge of [x, x + w]) {
      const left = Math.min(edge, ridge),
        right = Math.max(edge, ridge);
      const low = left === ridge ? 1.48 : 0.98,
        high = right === ridge ? 1.48 : 0.98;
      const rafter: Vertex[] = [
        [right, high - 0.06, far],
        [left, low - 0.06, far],
        [left, low, far],
        [right, high, far],
      ];
      mesh.face(0x805d3c, rafter, "log");
      // Turned side-on, the truss is seen from either side.
      if (east) mesh.face(0x805d3c, [...rafter].reverse(), "log");
    }
    if (cabin.complete) cabinInterior(mesh, x, z, chimneyX, chimneyZ, floor, cabin.hearth.lit);
  } else {
    // The door and window paint over the walls, so leave them out when the door faces away.
    const doorSeen = allSides || !east || cabin.origin.x + footprint.height < eyeX;
    if (cabin.sealed && doorSeen) cabinDoorAndWindow(mesh, x, front, w, floor);
    mesh.nextLayer();
    cabinRoof(mesh, x, z, w, d, chimneyX, chimneyZ, cabin.complete);
  }
  return mesh;
}

function cabinDoorAndWindow(mesh: Mesh, x: number, front: number, w: number, floor: number) {
  for (let board = 0; board < 5; board++)
    mesh.box(
      0x775436,
      x + w * (0.39 + board * 0.044),
      front + 0.08,
      floor,
      w * 0.043,
      0.08,
      0.76,
      "plank",
    );
  mesh.box(0xc8a172, x + w * 0.4, front + 0.16, 0.29, w * 0.2, 0.025, 0.06);
  mesh.box(0x604c37, x + 0.28, front + 0.16, 0.43, 0.37, 0.05, 0.32);
  mesh.box(0xc3ae7e, x + 0.31, front + 0.21, 0.46, 0.31, 0.02, 0.26);
  mesh.box(0x72583e, x + 0.45, front + 0.23, 0.46, 0.035, 0.02, 0.26);
  mesh.box(0x72583e, x + 0.31, front + 0.23, 0.58, 0.31, 0.025, 0.035);
  mesh.box(0x8d6947, x + 0.22, front + 0.14, 0.4, 0.49, 0.16, 0.045, "plank");
  mesh.box(0x4e4334, x + w * 0.56, front + 0.175, 0.52, 0.075, 0.036, 0.04);
}

function cabinRoof(
  mesh: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
  chimneyX: number,
  chimneyZ: number,
  complete: boolean,
) {
  const eaves = 0.98,
    rise = 0.59,
    roofWidth = w + 0.24;
  mesh.roof(x - 0.12, z - 0.1, roofWidth, d + 0.18, eaves, rise, 0x895d43);

  if (!complete) return;
  // The exposed chimney starts at the pitch of the east roof slope.
  mesh.nextLayer();
  const stack: Vertex[] = [
    [chimneyX, 1.92, chimneyZ],
    [chimneyX + 0.38, 1.92, chimneyZ],
    [chimneyX + 0.38, 1.92, chimneyZ + 0.35],
    [chimneyX, 1.92, chimneyZ + 0.35],
  ];
  const flashing = stack.map(
    ([cx, , cz]): Vertex => [cx, eaves + (rise * (x + w + 0.12 - cx)) / (roofWidth / 2), cz],
  );
  for (const [i, top] of stack.entries()) {
    const j = (i + 1) % stack.length;
    mesh.face(0x909081, [flashing[i], flashing[j], stack[j], top], "stone");
  }
  mesh.box(0xacaa94, chimneyX - 0.04, chimneyZ - 0.04, 1.92, 0.46, 0.43, 0.09);
  mesh.box(0x4b4d47, chimneyX + 0.04, chimneyZ + 0.04, 2.011, 0.3, 0.27, 0.008);
}

function cabinInterior(
  mesh: Mesh,
  x: number,
  z: number,
  chimneyX: number,
  chimneyZ: number,
  floor: number,
  lit: boolean,
) {
  // A plank bench at the rear leaves the walking and storage space visible.
  for (const dx of [0.24, 0.94])
    mesh.box(0x70533a, x + dx, z + 0.22, floor, 0.1, 0.25, 0.22, "log");
  mesh.box(0xab845d, x + 0.18, z + 0.19, floor + 0.22, 0.94, 0.31, 0.065, "plank");
  mesh.box(0x909081, chimneyX, chimneyZ, floor, 0.38, 0.35, 0.6, "stone");
  mesh.box(0x77766a, chimneyX - 0.1, chimneyZ + 0.23, floor, 0.57, 0.38, 0.22, "stone");
  mesh.box(0x989486, chimneyX - 0.07, chimneyZ + 0.32, 0.34, 0.1, 0.18, 0.24, "stone");
  mesh.box(0x989486, chimneyX + 0.35, chimneyZ + 0.32, 0.34, 0.1, 0.18, 0.24, "stone");
  mesh.box(0xa39c89, chimneyX - 0.09, chimneyZ + 0.29, 0.58, 0.56, 0.22, 0.1, "stone");
  mesh.box(0x3d3930, chimneyX + 0.03, chimneyZ + 0.35, 0.34, 0.32, 0.04, 0.21);
  mesh.log(chimneyX + 0.04, chimneyZ + 0.47, 0.34, 0.28, 0.035, true);
  if (lit) mesh.round(0xffaf49, chimneyX + 0.18, chimneyZ + 0.43, 0.34, 0.13, 0.01, 0.27, 5);
}

export function plotModel(plot: Plot, x: number, z: number, floor: number, site = plot.site) {
  const mesh = new Mesh();
  if (plot.timber === "Stump") {
    mesh.round(0x836242, x, z, 0, 0.2, 0.15, 0.21, 9);
    mesh.round(0xd2a775, x, z, 0.21, 0.15, 0.145, 0.025, 9);
    mesh.round(0xb28656, x, z, 0.235, 0.08, 0.08, 0.007, 9);
  }
  logPile(mesh, x, z, floor, plot.stock.logs);
  for (let j = 0; j < Math.min(6, plot.stock.firewood); j++) {
    mesh.box(
      0xcb995e,
      x - 0.33 + (j % 3) * 0.078,
      z + 0.12,
      floor + Math.floor(j / 3) * 0.065,
      0.065,
      0.26,
      0.07,
    );
  }
  if (plot.rawStone) {
    const size = plot.rawStone > 2 ? 0.41 : 0.31;
    mesh.round(0x747b71, x, z, floor, size, size * 0.73, size * 0.85, 7, 0.3, "stone");
  }
  if (plot.stock.stone) stonePile(mesh, x, z, floor, 3);
  return siteModel(site, x, z, mesh);
}

/** Up to four logs laid in pairs, along the z axis unless `alongX`. */
export function logPile(
  mesh: Mesh,
  x: number,
  z: number,
  floor: number,
  count: number,
  alongX = false,
) {
  for (let j = 0; j < Math.min(4, count); j++) {
    const across = 0.09 + (j % 2) * 0.13,
      along = 0.05 + Math.floor(j / 2) * 0.18;
    if (alongX) mesh.log(x + along - 0.16, z + across - 0.15, floor, 0.32, 0.06, true);
    else mesh.log(x + across, z + along, floor, 0.32, 0.06, false);
  }
}
/** Up to three stones heaped about a point. */
export function stonePile(mesh: Mesh, x: number, z: number, floor: number, count: number) {
  for (const [dx, dz, r] of [
    [-0.14, 0.05, 0.19],
    [0.13, 0.09, 0.15],
    [0.04, -0.16, 0.12],
  ].slice(0, count))
    mesh.round(0x93998c, x + dx, z + dz, floor, r, r * 0.38, r * 0.7, 9, dx * 5, "stone");
}

// Delivered materials wait in front of the cabin, right of the doorway as seen from outside.
// Points are in the south-facing model and turn with the cabin.
const pileSpots = { logs: { dx: 1.95, dz: 1.97 }, stone: { dx: 2.62, dz: 1.98 } } as const;
export function pileSpot(cabin: Cabin, material: keyof typeof pileSpots): Vertex {
  const { dx, dz } = pileSpots[material];
  return placeOnCabin(cabin, [cabin.origin.x + dx, 0, cabin.origin.y + dz]);
}
/** Materials delivered to a cabin but not yet built into a stage. */
export function cabinPiles(cabin: Cabin) {
  const mesh = new Mesh();
  mesh.place = cabinPlace(cabin);
  const { x, y } = cabin.origin;
  const logs = pileSpots.logs,
    stone = pileSpots.stone;
  logPile(mesh, x + logs.dx, y + logs.dz, 0, cabin.unused("logs"), true);
  stonePile(mesh, x + stone.dx, y + stone.dz, 0, cabin.unused("stone"));
  return mesh;
}

/** The cabin as built, with the part its latest stage added grown to `t` of its height. */
export function risingCabinModel(cabin: Cabin, inside: boolean, t: number) {
  const mesh = cabinModel(cabin, inside);
  if (t >= 1 || !cabin.stage) return mesh;
  // Below the first stage the cabin is only ground marks, so every face is new.
  const before = new Cabin(cabin.origin, cabin.facing);
  before.stage = cabin.stage - 1;
  before.hearth = cabin.hearth;
  mesh.rise(before.stage ? cabinModel(before, inside) : new Mesh(), t);
  return mesh;
}

export function siteModel(site: Plot["site"], x: number, z: number, mesh = new Mesh()) {
  // Delivered materials heap on the front of an unfinished outbuilding's ground mark.
  if (site && site.kind !== "Garden" && !site.complete && site.delivered) {
    if (plans[site.kind].material === "logs") logPile(mesh, x - 0.04, z - 0.12, 0, site.delivered);
    else stonePile(mesh, x, z + 0.1, 0, Math.min(3, site.delivered));
  }
  if (site?.kind === "Garden") {
    mesh.box(site.crop?.watered ? 0x573f2b : 0x795939, x - 0.42, z - 0.38, 0, 0.84, 0.76, 0.045);
    for (const row of [-0.24, 0, 0.24]) {
      mesh.box(0xa07a51, x - 0.37, z + row, 0.045, 0.74, 0.06, 0.045);
      if (site.crop)
        for (const col of [-0.24, 0, 0.24]) {
          const size = 0.045 + site.crop.days * 0.017;
          mesh.round(0x73954b, x + col, z + row, 0.08, size, size * 0.42, size * 1.25, 5);
          for (let leaf = 0; leaf < 5; leaf++) {
            const a = (leaf * 2 * Math.PI) / 5 + row,
              dx = Math.cos(a) * size,
              dz = Math.sin(a) * size;
            const cx = x + col,
              cz = z + row;
            mesh.face(leaf % 2 ? 0x789748 : 0x56783d, [
              [cx, 0.1, cz],
              [cx + dx + dz * 0.32, 0.14 + size, cz + dz - dx * 0.32],
              [cx + dx * 1.6, 0.12 + size, cz + dz * 1.6],
              [cx + dx - dz * 0.32, 0.14 + size, cz + dz + dx * 0.32],
            ]);
          }
        }
    }
  }
  if (site?.kind === "Well" && site.complete) {
    mesh.round(0x96998a, x, z, 0, 0.33, 0.33, 0.3, 12, 0, "stone");
    mesh.round(0x3e5957, x, z, 0.301, 0.23, 0.23, 0.005, 10);
    for (const dx of [-0.29, 0.22]) mesh.box(0x795839, x + dx, z - 0.04, 0.29, 0.07, 0.08, 0.43);
    mesh.box(0x906b47, x - 0.33, z - 0.05, 0.7, 0.66, 0.1, 0.08);
    mesh.log(x - 0.31, z + 0.015, 0.56, 0.73, 0.055, true);
    mesh.box(0xc6aa76, x + 0.03, z + 0.065, 0.27, 0.015, 0.015, 0.34);
    mesh.round(0x86613f, x + 0.03, z + 0.09, 0.28, 0.07, 0.088, 0.11, 10, 0, "plank");
    mesh.round(0x504a3e, x + 0.03, z + 0.09, 0.365, 0.088, 0.088, 0.02, 10);
    mesh.box(0x6c4e34, x + 0.4, z, 0.49, 0.045, 0.05, 0.14);
  }
  if (site?.kind === "Covered woodpile" && site.complete) {
    mesh.box(0x805b40, x - 0.33, z - 0.22, 0, 0.66, 0.45, 0.06, "plank");
    for (const dx of [-0.32, 0.26])
      for (const dz of [-0.22, 0.15])
        mesh.box(0x816347, x + dx, z + dz, 0.06, 0.06, 0.06, 0.43, "log");
    for (let i = 0; i < Math.min(12, site.stored); i++)
      mesh.log(
        x - 0.21 + (i % 4) * 0.135,
        z - 0.17,
        0.12 + Math.floor(i / 4) * 0.1,
        0.41,
        0.06,
        false,
      );
    mesh.roof(x - 0.4, z - 0.29, 0.8, 0.59, 0.48, 0.13, 0x8a654b);
  }
  if (site?.kind === "Pantry" && site.complete) {
    mesh.box(0xb08759, x - 0.31, z - 0.29, 0, 0.62, 0.58, 0.43, "plank");
    mesh.box(0x5c4938, x - 0.09, z + 0.29, 0, 0.18, 0.02, 0.34);
    mesh.roof(x - 0.38, z - 0.36, 0.76, 0.72, 0.42, 0.26, 0x79604d);
    if (site.stored) mesh.round(0xc5a46c, x - 0.22, z + 0.34, 0, 0.09, 0.06, 0.12, 7);
  }
  return mesh;
}
