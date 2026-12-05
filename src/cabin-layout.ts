import { buildingMaterials, type Cabin, footprint } from "./cabin";
import type { Vertex } from "./mesh";
import { coordinate, type Point } from "./world";

// Where things stand on a cabin, shared by the 3D models, effects and ground marks.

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

/** Just above the burning log, in front of the stone backing. */
export function firebox(cabin: Cabin): Vertex {
  const { x, z } = chimneyAt(cabin.origin);
  return placeOnCabin(cabin, [x + 0.18, 0.47, z + 0.46]);
}

// Delivered materials wait in front of the cabin, right of the doorway as seen from outside.
// Points are in the south-facing model and turn with the cabin.
const pileSpots = { logs: { dx: 1.95, dz: 1.97 }, stone: { dx: 2.62, dz: 1.98 } } as const;
export function pileSpot(cabin: Cabin, material: keyof typeof pileSpots): Vertex {
  const { dx, dz } = pileSpots[material];
  return placeOnCabin(cabin, [cabin.origin.x + dx, 0, cabin.origin.y + dz]);
}

/** Where a cabin's unused materials lie, such as "P9 · 2 logs at Q10", for tests and tools. */
export function pileLabel(cabin: Cabin) {
  const parts = buildingMaterials
    .filter((material) => cabin.unused(material))
    .map((material) => {
      const [x, , z] = pileSpot(cabin, material);
      const tile = coordinate({ x: Math.floor(x), y: Math.floor(z) });
      const count = cabin.unused(material);
      return `${count} ${material === "logs" && count === 1 ? "log" : material} at ${tile}`;
    });
  return parts.length ? `${coordinate(cabin.origin)} · ${parts.join(", ")}` : "";
}
