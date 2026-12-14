import type { Light } from "./daylight";

// The wilderness soundscape as a pure function of the homestead and campaign: which layers
// play and how loud, and which wildlife may call. The scene gathers the inputs, and
// `scene3d-soundscape.ts` plays the result. Extend the inputs and this function to add
// layers or calls; anything that changes the set of layers crossfades on its own.

export type SoundSeason = "Spring" | "Summer" | "Autumn" | "Winter" | "Thaw" | "None";

/** A lit fire: a cabin's hearth or the tent's campfire, in tile units. */
export interface SoundFire {
  kind: "hearth" | "camp";
  x: number;
  z: number;
  /** Pieces of firewood left in it. */
  fuel: number;
}

export interface SoundscapeInput {
  season: SoundSeason;
  weather: "Clear" | "Rain" | "Cold spell";
  /** The part of the day, as the daylight clock reports it. */
  phase: Light["phase"];
  /** The first part of the day after sunrise, when the dawn chorus sings. */
  morning?: boolean;
  /** The settler is inside a cabin, as the cutaway shows. */
  inside: boolean;
  /** Where the settler stands, in tile units at the tile centre. */
  settler: { x: number; z: number };
  fires: SoundFire[];
  /** The settler stands in the pitched tent. */
  inTent?: boolean;
  /** Snow cover on the ground, from 0 to 1, as the scene's look dresses it. */
  snow?: number;
}

export interface Soundscape {
  /** Wilderness layer names with their base levels, from 0 to 1. */
  layers: Record<string, number>;
  /** Wildlife that may call now, by sound name. Empty when the wilderness is silent. */
  wildlife: string[];
  /** Outdoor sound is muffled, because the settler is inside a cabin. */
  muffled: boolean;
  /** Snow on the ground hushes the wilderness. */
  hushed: boolean;
}

// Wildlife of the Illinois Country around 1750 by season and part of the day: day, evening
// (the hour before the last hour of daylight) and night. The campaign rests at dusk, so night
// calls start with the final "low" hour, as the low-fire warning does. Winter is near silent
// by day. A spring morning adds the dawn chorus.
type Pools = { day: string[]; evening: string[]; dark: string[] };
const summer: Pools = {
  day: ["cardinal", "blue-jay"],
  evening: ["cicadas", "katydids"],
  dark: ["whip-poor-will", "katydids"],
};
const winter: Pools = { day: [], evening: [], dark: ["barred-owl", "wolves"] };
const wildlifePools: Record<SoundSeason, Pools> = {
  Spring: {
    day: ["cardinal", "geese-north"],
    evening: ["spring-peepers"],
    dark: ["spring-peepers"],
  },
  Summer: summer,
  Autumn: {
    day: ["woodpecker-drum", "pileated-woodpecker", "passenger-pigeons", "geese-south"],
    evening: ["geese-south", "barred-owl"],
    dark: ["barred-owl"],
  },
  Winter: winter,
  // The campaign's thaw comes at the turn of the year: still winter for the wildlife.
  Thaw: winter,
  // Play without a campaign hears a summer day.
  None: summer,
};

/** Wildlife that may call for the season and part of the day. */
export function wildlifePool(season: SoundSeason, phase: Light["phase"], morning = false) {
  const pools = wildlifePools[season];
  if (phase === "low" || phase === "dark") return pools.dark;
  if (phase === "evening") return pools.evening;
  return morning && season === "Spring" ? ["dawn-chorus", ...pools.day] : pools.day;
}

/** Pieces of firewood left at which a fire burns low: it will not see out the night. */
const lowFuel = 1;

/** Bare branches from the winter until the leaves come back. */
const bare = (season: SoundSeason) => season === "Winter" || season === "Thaw";

/** Loudness of a fire heard from `far` tiles away: full beside it, a murmur across the clearing. */
export const fireLevel = (far: number) => Math.min(1, 0.15 + 0.85 / (1 + Math.max(0, far - 1) / 2));

/**
 * Loudness of the river with the camera looking at a point `far` tiles from mid-stream: full
 * at the water's edge, about 4 tiles out, and close to silent across the clearing.
 */
export const riverLevel = (far: number) => Math.exp(-Math.max(0, far - 4) / 2.5);

export function soundscape(input: SoundscapeInput): Soundscape {
  const layers: Record<string, number> = {
    [bare(input.season) ? "wind-bare" : "wind-leaves"]: 0.6,
    // Under winter ice the river only murmurs.
    river: input.season === "Winter" ? 0.35 : 0.7,
  };
  const far = (fire: SoundFire) => Math.hypot(fire.x - input.settler.x, fire.z - input.settler.z);
  const nearest = [...input.fires].sort((a, b) => far(a) - far(b))[0];
  for (const kind of ["camp", "hearth"] as const) {
    const near = input.fires.filter((fire) => fire.kind === kind).map(far);
    if (near.length) layers[`fire-${kind}`] = fireLevel(Math.min(...near));
  }
  // The settler's nearest fire burning low as night falls: its crackle thins and the wind
  // rises. The campaign rests at dusk, so night here starts with the last hour of daylight.
  const night = input.phase === "low" || input.phase === "dark";
  if (nearest && night && nearest.fuel <= lowFuel) {
    layers["fire-low"] = layers[`fire-${nearest.kind}`];
    delete layers[`fire-${nearest.kind}`];
    layers["wind-rising"] = 0.5;
  }
  Object.assign(layers, weatherLayers(input));
  return {
    layers,
    wildlife: wildlifePool(input.season, input.phase, input.morning),
    muffled: input.inside,
    hushed: (input.snow ?? 0) >= hushingSnow,
  };
}

/** Snow cover deep enough to hush the wilderness: winter's and the cold spell's, not the thaw's. */
const hushingSnow = 0.5;

/**
 * Weather layers. Rain falls on whatever shelters the settler: tent canvas, the cabin roof or
 * the open woods, with thunder far off. A cold spell howls and cracks freezing trees.
 */
function weatherLayers(input: SoundscapeInput): Record<string, number> {
  if (input.weather === "Rain") {
    const rain = input.inside ? "rain-roof" : input.inTent ? "rain-canvas" : "rain";
    return { [rain]: 0.7, thunder: 0.8 };
  }
  if (input.weather === "Cold spell") return { "wind-howl": 0.6, "frost-cracks": 0.8 };
  return {};
}

/** Whether two soundscapes play different layers, so the change should crossfade. */
export const changedLayers = (a: Soundscape, b: Soundscape) => {
  const before = Object.keys(a.layers).sort().join();
  return before !== Object.keys(b.layers).sort().join();
};
