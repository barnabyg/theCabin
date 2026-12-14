import { firebox } from "./cabin-layout";
import { currentLight } from "./daylight";
import { centre, section } from "./scene3d-river-shape";
import { lookParams, type SceneLook } from "./scene3d-look";
import { gust } from "./scene3d-wind";
import { type Listener, setLayerLevel, setLayers, setOutdoors } from "./sound";
import { every, pageSeconds } from "./sound-clock";
import { changedLayers, type Soundscape, type SoundFire, soundscape } from "./soundscape";
import "./wilderness-sounds";
import type { Homestead } from "./world";

// Plays the wilderness soundscape for the scene. Each sync gathers the homestead's state into
// the pure `soundscape` function and crossfades any change of layers; a tick on the page
// clock then shapes the levels: wind with the gusts that move the trees, the river with the
// camera's distance from the water.

/** Seconds layers crossfade over when the day, season or fires change. */
export const crossfadeSeconds = 3;
/** How often the levels follow the gusts and the camera, in milliseconds. */
const tickMs = 250;

/** The settler's homestead as the soundscape hears it. */
export function soundscapeInput(game: Homestead, look: SceneLook) {
  const fires: SoundFire[] = [];
  const { pitched, campfire } = game.tent;
  if (pitched && campfire?.lit)
    fires.push({ kind: "camp", x: pitched.x + 0.78, z: pitched.y + 0.76, fuel: campfire.fuel });
  for (const cabin of game.cabins)
    if (cabin.complete && cabin.hearth.lit) {
      const [x, , z] = firebox(cabin);
      fires.push({ kind: "hearth", x, z, fuel: cabin.hearth.fuel });
    }
  return {
    season: look.season,
    weather: look.weather,
    phase: currentLight().phase,
    inside: game.cabins.some((cabin) => cabin.stage > 0 && cabin.contains(game.position)),
    inTent: game.tent.contains(game.position),
    snow: lookParams(look).snow,
    settler: { x: game.position.x + 0.5, z: game.position.y + 0.5 },
    fires,
  };
}

/** How loud the river sounds with the camera looking at ground point x, z, from 0 to 1. */
function riverNear({ x, z }: Listener) {
  const far = Math.abs(z - centre(section(x)));
  return 0.3 + 0.7 / (1 + Math.max(0, far - 4) / 6);
}

export function startSoundscape(game: Homestead, look: () => SceneLook, camera: () => Listener) {
  let playing: Soundscape = { layers: {}, wildlife: [], muffled: false, hushed: false };

  /** The level of each layer now, after the gusts and the camera. */
  function level(name: string, base: number) {
    const view = camera();
    if (name.startsWith("wind-")) return base * (0.45 + 0.55 * gust(pageSeconds(), view.x, view.z));
    if (name === "river") return base * riverNear(view);
    return base;
  }
  const levels = () =>
    Object.fromEntries(
      Object.entries(playing.layers).map(([name, base]) => [name, level(name, base)]),
    );

  every(tickMs, () => {
    for (const [name, value] of Object.entries(levels())) setLayerLevel(name, value);
  });

  /** Bring the soundscape in line with the homestead after a render. */
  function sync() {
    const next = soundscape(soundscapeInput(game, look()));
    const changed = changedLayers(playing, next);
    playing = next;
    setOutdoors(next);
    if (changed) setLayers(levels(), crossfadeSeconds);
    else for (const [name, value] of Object.entries(levels())) setLayerLevel(name, value);
  }
  return { sync };
}
