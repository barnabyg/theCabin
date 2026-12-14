import { firebox } from "./cabin-layout";
import { currentLight, type Light } from "./daylight";
import { centre, section } from "./scene3d-river-shape";
import { lookParams, type SceneLook } from "./scene3d-look";
import { gust } from "./scene3d-wind";
import {
  type Listener,
  onSoundReady,
  playSound,
  setLayerLevel,
  setLayers,
  setOutdoors,
} from "./sound";
import { every, nowAndThen, pageSeconds } from "./sound-clock";
import { changedLayers, type Soundscape, type SoundFire, soundscape } from "./soundscape";
import "./wilderness-sounds";
import "./wildlife-sounds";
import type { Homestead } from "./world";

// Plays the wilderness soundscape for the scene. Each sync gathers the homestead's state into
// the pure `soundscape` function and crossfades any change of layers; a tick on the page
// clock then shapes the levels: wind with the gusts that move the trees, the river with the
// camera's distance from the water.

/** Seconds layers crossfade over when the day, season or fires change. */
export const crossfadeSeconds = 3;
/** How often the levels follow the gusts and the camera, in milliseconds. */
const tickMs = 250;
/** Shortest and longest wait between wildlife calls, in milliseconds: sparse and irregular. */
const wildlifeMs = [20_000, 70_000] as const;
/** Calls heard from the river rather than the woods around the clearing. */
const riverside = new Set(["spring-peepers"]);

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
  const light = currentLight();
  return {
    season: look.season,
    weather: look.weather,
    phase: light.phase,
    morning: light.phase === "day" && light.progress < 0.25,
    inside: game.cabins.some((cabin) => cabin.stage > 0 && cabin.contains(game.position)),
    inTent: game.tent.contains(game.position),
    snow: lookParams(look).snow,
    settler: { x: game.position.x + 0.5, z: game.position.y + 0.5 },
    fires,
  };
}

/** Somewhere off in the wilderness around the camera for a call, or along the river. */
function callFrom(name: string, { x, z }: Listener) {
  const bearing = Math.random() * Math.PI * 2;
  const far = 8 + Math.random() * 10;
  const at = { x: x + Math.sin(bearing) * far, z: z + Math.cos(bearing) * far };
  if (riverside.has(name)) at.z = centre(section(at.x));
  return at;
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

  // Wildlife calls once audio has started, now and then, from whatever pool plays now.
  let listening = false;
  onSoundReady(() => {
    listening = true;
  });
  nowAndThen(...wildlifeMs, () => {
    const pool = playing.wildlife;
    if (!listening || !pool.length) return;
    const name = pool[Math.floor(Math.random() * pool.length)];
    playSound(name, { at: callFrom(name, camera()) });
  });

  every(tickMs, () => {
    for (const [name, value] of Object.entries(levels())) setLayerLevel(name, value);
  });

  // A lone wolf howls far off once each evening as the last hour of daylight begins, beside
  // the clock's daylight warning. Work or rest that carries the evening straight past dusk
  // howls as the day ends. A howl due before audio can play, as in a game restored in the
  // last hour, waits for it. The campaign rests at dusk, so the sky is dark only once the
  // campaign is over, and that stays quiet.
  let seen: Light | undefined;
  let howled = false;
  let waiting = false;
  const howl = () => playSound("sunset-howl", { at: callFrom("", camera()) });
  onSoundReady(() => {
    if (waiting) waiting = !howl();
  });
  function warnOfDark(next: Light) {
    const newDay = !!seen && next.progress < seen.progress;
    const pastDusk = newDay && seen?.phase === "evening" && !howled;
    seen = next;
    if (newDay) {
      howled = false;
      waiting = false;
    }
    if (pastDusk) howl();
    else if (!howled && next.phase === "low") {
      howled = true;
      waiting = !howl();
    }
  }

  /** Bring the soundscape in line with the homestead after a render. */
  function sync() {
    const input = soundscapeInput(game, look());
    warnOfDark(currentLight());
    const next = soundscape(input);
    const changed = changedLayers(playing, next);
    playing = next;
    setOutdoors(next);
    if (changed) setLayers(levels(), crossfadeSeconds);
    else for (const [name, value] of Object.entries(levels())) setLayerLevel(name, value);
  }
  return { sync };
}
