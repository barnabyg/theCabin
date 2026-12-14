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
  /** Wildlife that may call now, by sound name. Empty until wildlife calls are added. */
  wildlife: string[];
  /** Outdoor sound is muffled, because the settler is inside a cabin. */
  muffled: boolean;
  /** Snow on the ground hushes the wilderness. */
  hushed: boolean;
}

/** Bare branches from the winter until the leaves come back. */
const bare = (season: SoundSeason) => season === "Winter" || season === "Thaw";

/** Loudness of a fire heard from `far` tiles away: full beside it, a murmur across the clearing. */
export const fireLevel = (far: number) => Math.min(1, 0.15 + 0.85 / (1 + Math.max(0, far - 1) / 2));

export function soundscape(input: SoundscapeInput): Soundscape {
  const layers: Record<string, number> = {
    [bare(input.season) ? "wind-bare" : "wind-leaves"]: 0.6,
    // Under winter ice the river only murmurs.
    river: input.season === "Winter" ? 0.35 : 0.7,
  };
  for (const kind of ["camp", "hearth"] as const) {
    const near = input.fires
      .filter((fire) => fire.kind === kind)
      .map((fire) => Math.hypot(fire.x - input.settler.x, fire.z - input.settler.z));
    if (near.length) layers[`fire-${kind}`] = fireLevel(Math.min(...near));
  }
  Object.assign(layers, weatherLayers(input));
  return {
    layers,
    wildlife: [],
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
