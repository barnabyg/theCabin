import { LAND_ROWS } from "./world";

// The shape of the river south of the clearing, as plain functions of x (east) and z
// (south): banks that wander and change width, shingle beaches on the inside of the bends,
// a cut bank on the outside, and a bed of pools and riffles whose deepest line swings from
// side to side. The ground, riverbed, water, rocks and reeds all read it.

export const WATER_LEVEL = -0.1;
export const WEST = -80,
  EAST = 96;
/** The ground south of the river reaches this far. */
export const SOUTH_EDGE = LAND_ROWS + 60;
/** The bed tucks this far under the grass, a little below it. */
export const TUCK = 0.06,
  TUCK_Y = -0.012;

const clamp01 = (t: number) => Math.min(1, Math.max(0, t));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/**
 * How free the banks are to wander: 0 along the clearing (x -3 to 19), where the north bank
 * stays on the clearing's south edge so every tile stays on land, rising to 1 beyond.
 */
export const freedom = (x: number) => 1 - smooth(-10, -3, x) * (1 - smooth(19, 27, x));

/** Gentle bumps in [-1, 1] for the bed, the shingle and scattering. */
export function wobble(x: number, z: number) {
  return (
    0.5 * Math.sin(x * 1.7 + z * 0.6) * Math.sin(z * 2.3 - x * 0.4) +
    0.5 * Math.sin(x * 0.53 - z * 1.1 + 1.3)
  );
}

export interface Section {
  /** The grass edges of the north and south banks. */
  north: number;
  south: number;
  /** Where the water meets the stones on each side. */
  waterNorth: number;
  waterSouth: number;
  /** Where the deepest line runs, as a share of the way from north to south waterline. */
  thalweg: number;
  /** Depth of the deepest line below the water. */
  depth: number;
  /** How far the cut bank drops below the grass on each side. */
  lipNorth: number;
  lipSouth: number;
}

/** The river's cross-section at x. */
export function section(x: number): Section {
  const free = freedom(x);
  const north =
    LAND_ROWS + free * (0.9 + 0.55 * Math.sin(0.13 * x + 0.4) + 0.35 * Math.sin(0.29 * x + 2.1));
  const width =
    9.1 +
    1.1 * Math.sin(0.083 * x + 1.3) +
    0.5 * Math.sin(0.21 * x + 0.2) +
    0.25 * Math.sin(0.47 * x + 1);
  const south = north + width;
  // The deep line swings between the banks; the beach grows on the far, inner side.
  const thalweg = 0.5 + 0.24 * Math.sin(0.11 * x + 0.7) + 0.05 * Math.sin(0.37 * x);
  const towardsSouth = clamp01((thalweg - 0.5) / 0.26),
    towardsNorth = clamp01((0.5 - thalweg) / 0.26);
  const beachNorth = 0.5 + 1.1 * towardsSouth + 0.15 * Math.sin(0.41 * x + 1);
  const beachSouth = 0.5 + 1.2 * towardsNorth + 0.15 * Math.sin(0.37 * x + 2);
  const depth = 0.5 + 0.17 * Math.sin(0.17 * x + 0.3) + 0.09 * Math.sin(0.43 * x + 1.9);
  return {
    north,
    south,
    waterNorth: north + beachNorth,
    waterSouth: south - beachSouth,
    thalweg,
    depth,
    lipNorth: 0.02 + 0.05 * towardsNorth,
    lipSouth: 0.02 + 0.05 * towardsSouth,
  };
}

/** The middle of the channel at x, which the current follows. */
export function centre(s: Section) {
  return s.waterNorth + (s.waterSouth - s.waterNorth) * s.thalweg;
}

/** Height of the riverbed (or the grass, 0) at x, z. */
export function bedHeight(x: number, z: number, s = section(x)) {
  if (z < s.north - TUCK || z > s.south + TUCK) return 0;
  if (z <= s.north) return TUCK_Y;
  if (z >= s.south) return TUCK_Y;
  const bump = wobble(x, z);
  if (z < s.waterNorth) {
    const f = (z - s.north) / (s.waterNorth - s.north);
    return -s.lipNorth + (WATER_LEVEL + s.lipNorth) * f ** 2 + 0.01 * bump * (1 - f);
  }
  if (z > s.waterSouth) {
    const f = (s.south - z) / (s.south - s.waterSouth);
    return -s.lipSouth + (WATER_LEVEL + s.lipSouth) * f ** 2 + 0.01 * bump * (1 - f);
  }
  const u = (z - s.waterNorth) / (s.waterSouth - s.waterNorth);
  const t = u < s.thalweg ? u / s.thalweg : (1 - u) / (1 - s.thalweg);
  const shape = Math.sin((Math.PI / 2) * t) ** 0.9;
  // Bars and hollows along the bed, gentler towards the waterline so the edge only wavers.
  return WATER_LEVEL - s.depth * shape + bump * (0.015 + 0.06 * shape);
}

/** How fast the water runs at x, z, from about 0.25 at the edges to 1 in a fast riffle. */
export function speedAt(z: number, s: Section) {
  const u = clamp01((z - s.waterNorth) / (s.waterSouth - s.waterNorth));
  // Fastest over the deep line, and faster where the river runs shallow.
  const t = u < s.thalweg ? u / s.thalweg : (1 - u) / (1 - s.thalweg);
  const across = Math.sin((Math.PI / 2) * t) ** 0.6;
  const riffle = 0.8 + 0.35 * (1 - smooth(0.3, 0.75, s.depth));
  return Math.min(1, 0.22 + 0.78 * across * riffle);
}

/** Sample points along the river: fine near the clearing, coarse at the far ends. */
export function columns() {
  const xs: number[] = [];
  for (let x = WEST; x < EAST; x += Math.abs(x - 8) < 52 ? 0.4 : 1) xs.push(x);
  xs.push(EAST);
  return xs;
}

/**
 * The rows of a cross-section, north to south: under the north grass, the cut bank, the
 * shingle, the waterline, the channel, and the same again up the south side.
 */
export function rows(s: Section) {
  const zs = [s.north - TUCK, s.north + 0.02];
  for (const f of [0.35, 0.7]) zs.push(s.north + 0.02 + (s.waterNorth - s.north - 0.02) * f);
  zs.push(s.waterNorth);
  const CHANNEL = 14;
  for (let k = 1; k < CHANNEL; k++) {
    const u = (1 - Math.cos((Math.PI * k) / CHANNEL)) / 2;
    zs.push(s.waterNorth + (s.waterSouth - s.waterNorth) * u);
  }
  zs.push(s.waterSouth);
  for (const f of [0.7, 0.35]) zs.push(s.south - 0.02 - (s.south - 0.02 - s.waterSouth) * f);
  zs.push(s.south - 0.02, s.south + TUCK);
  return zs;
}
/** Rows from `rows` that lie between the waterlines. */
export const WET_ROWS = { first: 4, last: 4 + 14 };
