import { element } from "./ui";

/** Minutes before dusk when the light starts to warm. */
const WARM_MINUTES = 120;
/** Minutes before dusk when the light starts to dim towards night. */
const DIM_MINUTES = 90;
/** Under this many minutes the clock warns that daylight is short. */
export const LOW_DAYLIGHT = 60;

const clamp = (value: number) => Math.min(1, Math.max(0, value));

export interface Light {
  /** Share of the day spent, from 0 at dawn to 1 at dusk. */
  progress: number;
  /** Amber glow over the map, rising through the evening and gone by night. */
  glow: number;
  /** How far the map has dimmed towards night, from 0 to 1. */
  dusk: number;
  phase: "day" | "evening" | "low" | "dark";
}

export type Sky = "day" | "dark" | "dawn";

export function light(minutes: number, dayLength: number, sky: Sky): Light {
  if (sky === "dark") return { progress: 1, glow: 0, dusk: 1, phase: "dark" };
  if (sky === "dawn") return { progress: 0, glow: 0, dusk: 0, phase: "day" };
  const warmth = clamp((WARM_MINUTES - minutes) / WARM_MINUTES);
  const dusk = clamp((DIM_MINUTES - minutes) / DIM_MINUTES);
  return {
    progress: dayLength > 0 ? clamp(1 - minutes / dayLength) : 1,
    glow: warmth * (1 - dusk),
    dusk,
    phase: minutes < LOW_DAYLIGHT ? "low" : minutes <= WARM_MINUTES ? "evening" : "day",
  };
}

let dayLength = 0;
let lastMinutes = 0;
let lastLight: Light = light(0, 0, "dawn");
/** How far the map has dimmed towards night at the last render, from 0 to 1. */
export const currentDusk = () => lastLight.dusk;
/** The light at the last render. */
export const currentLight = () => lastLight;

/**
 * Moves the sun along the clock's arc and shades the map for the time of day.
 * The sky is dark from nightfall or sundown, and dawn once a night has ended.
 */
export function renderDaylight(minutes: number, sky: Sky) {
  // A new day starts whenever daylight goes up. Its length sets the arc's span.
  if (minutes > lastMinutes) dayLength = minutes;
  lastMinutes = minutes;
  const state = light(minutes, dayLength, sky);
  lastLight = state;
  const arc = element("sun-arc");
  arc.dataset.progress = String(Math.round(state.progress * 100));
  const angle = Math.PI * (1 - state.progress);
  const sun = element("sun");
  sun.setAttribute("cx", (32 + 26 * Math.cos(angle)).toFixed(2));
  sun.setAttribute("cy", (30 - 26 * Math.sin(angle)).toFixed(2));
  element("daylight").dataset.phase = state.phase;
  element("daylight-warning").hidden = state.phase !== "low";
  const board = element("map-panel").querySelector<HTMLElement>(".board");
  if (!board) return;
  board.dataset.phase = state.phase;
  board.style.setProperty("--dusk", state.dusk.toFixed(3));
  board.style.setProperty("--glow", state.glow.toFixed(3));
}
