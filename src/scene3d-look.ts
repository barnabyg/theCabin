import { type Campaign, coldSpellDay, finalDay, winterDay } from "./campaign";
import type { NightSeason } from "./night";

/**
 * How the season and weather dress the 3D scene. Terrain, river, objects and light each
 * take the same look, so the seasons ticket can set it in one place.
 */
export interface SceneLook {
  season: NightSeason | "None";
  weather: "Clear" | "Rain" | "Cold spell";
  /** Fractions derived from the saved date. Standalone seasonal views use representative defaults. */
  leafFall?: number;
  melt?: number;
}
export const plainLook: SceneLook = { season: "None", weather: "Clear" };

/** The campaign day's look: its season and weather, as the night panel reports them. */
export function lookOf(campaign?: Campaign): SceneLook {
  if (!campaign) return plainLook;
  const day = campaign.market.spring.day;
  // The campaign ends on thaw morning. Start opening the channel after the
  // last cold spell so successive mornings expose more water and worn earth.
  return {
    season: campaign.season,
    weather: campaign.weatherTonight ?? "Clear",
    leafFall: Math.min(1, (day - 1) / (winterDay - 1)),
    melt: Math.min(1, Math.max(0, (day - coldSpellDay) / (finalDay + 1 - coldSpellDay))),
  };
}
export const sameLook = (a: SceneLook, b: SceneLook) =>
  a.season === b.season &&
  a.weather === b.weather &&
  a.leafFall === b.leafFall &&
  a.melt === b.melt;

/** Colours and amounts the 3D modules dress themselves with, derived from a look. */
export interface LookParams {
  /** Multiplies the grass texture. */
  grass: [number, number, number];
  /** Share of the grass gone to straw, and the straw's colour. */
  dryness: number;
  dry: number;
  /** Flowers or fallen leaves dotted over the grass: colour and amount. */
  speck: number;
  speckAmount: number;
  /** Snow cover from 0 (none) to 1 (all but steep faces). */
  snow: number;
  /** Fraction of winter ice remaining, before local current and bank exposure. */
  ice: number;
  /** Fraction of leaf sprays or distant crowns still attached. */
  canopy: number;
  /** Rain or meltwater darkening the ground and objects, from 0 to 1. */
  wet: number;
  /** Leaves on the broadleaf trees of the forest, or null when they are bare. */
  leaves: number | null;
  /** Grass tufts near the camera: colour and height (0 hides them). */
  tuft: number;
  tuftHeight: number;
  hills: number;
  /** Sky at noon, sun tint and strength, and fog distances. */
  sky: number;
  sun: number;
  sunScale: number;
  fogNear: number;
  fogFar: number;
  /** A blue cast over the scene, from 0 to 1. */
  cold: number;
  rain: boolean;
}

type SeasonParams = Omit<LookParams, "cold" | "rain">;
const summer: SeasonParams = {
  grass: [1.04, 1.02, 0.76],
  dryness: 0.3,
  dry: 0xb7a75c,
  speck: 0xe6c24a,
  speckAmount: 0.35,
  snow: 0,
  ice: 0,
  canopy: 1,
  wet: 0,
  leaves: 0x4c7a30,
  tuft: 0x7d9840,
  tuftHeight: 1.15,
  hills: 0x4a6538,
  sky: 0xa9cde8,
  sun: 0xfff0cc,
  sunScale: 1.08,
  fogNear: 45,
  fogFar: 125,
};
const seasons: Record<SceneLook["season"], SeasonParams> = {
  // Outside the campaign the clearing keeps its plain summer green.
  None: {
    ...summer,
    grass: [1, 1, 1],
    dryness: 0.1,
    speck: 0xe8e0b0,
    speckAmount: 0.12,
    leaves: 0x5f8a3c,
    tuft: 0x6f9445,
    tuftHeight: 1,
    hills: 0x46613f,
    sky: 0xb9d3e3,
    sun: 0xfff1d6,
    sunScale: 1,
    fogNear: 40,
    fogFar: 110,
  },
  Spring: {
    ...summer,
    grass: [0.96, 1.12, 0.86],
    dryness: 0.04,
    speck: 0xf4efd2,
    speckAmount: 0.8,
    wet: 0.08,
    leaves: 0x9cc75a,
    tuft: 0x86b24e,
    tuftHeight: 0.8,
    hills: 0x55743f,
    sky: 0xbcd9ea,
    sun: 0xfff4de,
    sunScale: 1,
    fogNear: 42,
    fogFar: 115,
  },
  Summer: summer,
  Autumn: {
    ...summer,
    grass: [1.08, 0.92, 0.62],
    dryness: 0.62,
    dry: 0xa88a4c,
    speck: 0xc0602a,
    speckAmount: 0.95,
    wet: 0.05,
    leaves: 0xd2862a,
    tuft: 0xa59048,
    tuftHeight: 1,
    hills: 0x6a5f3a,
    sky: 0xc6cdd0,
    sun: 0xffe2b8,
    sunScale: 0.92,
    fogNear: 32,
    fogFar: 100,
  },
  Winter: {
    ...summer,
    grass: [0.9, 0.92, 0.85],
    dryness: 0.7,
    dry: 0x8f8a6a,
    speckAmount: 0,
    snow: 1,
    ice: 1,
    canopy: 0,
    leaves: null,
    tuft: 0x9c9670,
    tuftHeight: 0,
    hills: 0xdfe7ec,
    sky: 0xd3dde6,
    sun: 0xf4f6ff,
    sunScale: 0.82,
    fogNear: 30,
    fogFar: 95,
  },
  Thaw: {
    ...summer,
    grass: [0.86, 0.94, 0.74],
    dryness: 0.55,
    dry: 0x857a52,
    speckAmount: 0,
    snow: 0.45,
    ice: 0.22,
    canopy: 0,
    wet: 0.4,
    leaves: null,
    tuft: 0x8a8a5a,
    tuftHeight: 0.45,
    hills: 0x8d9a86,
    sky: 0xc2d2dc,
    sun: 0xfbf6ea,
    sunScale: 0.9,
    fogNear: 34,
    fogFar: 105,
  },
};

export function lookParams(look: SceneLook): LookParams {
  const params: LookParams = { ...seasons[look.season], cold: 0, rain: false };
  if (look.season === "Autumn") {
    const fall = look.leafFall ?? 0;
    params.canopy = 1 - fall * fall;
    params.leaves = fall < 0.45 ? 0xd2862a : fall < 0.75 ? 0xb66126 : 0x855032;
    params.dryness += 0.26 * fall;
    params.tuftHeight -= 0.5 * fall;
  }
  if (look.season === "Winter" && look.melt) {
    const melt = look.melt;
    params.snow += melt * (seasons.Thaw.snow - params.snow);
    params.ice += melt * (seasons.Thaw.ice - params.ice);
    params.wet = melt * seasons.Thaw.wet;
    params.tuftHeight = melt * seasons.Thaw.tuftHeight;
    params.hills = melt < 0.5 ? 0xc3cdd0 : 0xabb6ac;
  }
  if (look.weather === "Rain")
    Object.assign(params, {
      rain: true,
      wet: Math.max(params.wet, 0.65),
      sky: 0x98a3ab,
      sun: 0xdfe6ea,
      sunScale: params.sunScale * 0.45,
      fogNear: 18,
      fogFar: 75,
    });
  if (look.weather === "Cold spell")
    Object.assign(params, {
      cold: 1,
      snow: Math.max(params.snow, 0.6),
      sky: 0xcbdff0,
      sun: 0xe2ecff,
      sunScale: params.sunScale * 0.9,
      fogNear: 26,
      fogFar: 90,
    });
  return params;
}
