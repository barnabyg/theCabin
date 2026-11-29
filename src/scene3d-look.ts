import type { Campaign } from "./campaign";

/**
 * How the season and weather dress the 3D scene. Terrain, river, objects and light each
 * take the same look, so the seasons ticket can set it in one place.
 */
export interface SceneLook {
  season: Campaign["season"] | "None";
  weather: "Clear" | "Rain" | "Cold spell";
}
export const plainLook: SceneLook = { season: "None", weather: "Clear" };
