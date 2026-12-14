import type { Page } from "@playwright/test";
import { forestDepth, plotIndex } from "../src/map-grid";
export const action = (page: Page, name: RegExp) => page.getByRole("button", { name }).click();
// Building cards toggle, so choose one only when it is not already placing.
export async function chooseBuilding(page: Page, kind: string) {
  const card = page.locator("#build-bar").getByRole("button", { name: kind, exact: true });
  if ((await card.getAttribute("aria-pressed")) !== "true") await card.click();
}
/** A tile's button, such as "I9". It is visually hidden and takes no pointer input. */
export const tile = (page: Page, code: string) =>
  page.getByRole("button", { name: code, exact: true });
/** Choose a tile the keyboard way: focus its hidden button and press Enter. */
/**
 * In placement, point the cabin's door at a tile the keyboard way, by focusing it. A south door
 * at Q10 puts the cabin on the open ground at P9; at J10, on the wooded ground at I9.
 */
export const pointDoorAt = (page: Page, code: string) => tile(page, code).focus();
export async function selectTile(page: Page, code: string) {
  await tile(page, code).focus();
  await page.keyboard.press("Enter");
}
export async function walkTo(page: Page, code: string) {
  await selectTile(page, code);
  const walk = page.getByRole("button", { name: /^Walk here/ });
  if (await walk.count()) await walk.click();
}
export const cabinStages = [
  "Set footings and sills",
  "Raise wall posts",
  "Frame and shingle roof",
  "Daub joints and fit door",
  "Build hearth and chimney",
] as const;

export async function finishDeliveredCabin(page: Page) {
  for (const stage of cabinStages) await action(page, new RegExp(`^${stage}`));
}

export async function reserveOpen(page: Page) {
  await action(page, /^Build menu/);
  await pointDoorAt(page, "Q10");
  await action(page, /^Reserve footprint/);
}

// --- The scene's test hook ------------------------------------------------------------------
// Assertions read DOM state and `window.__cabin3d`, never pixels.

export interface Framing {
  y?: number;
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  distance: number;
}
interface Hook {
  screenOf(code: string): { x: number; y: number };
  screenAt(x: number, height: number, z: number): { x: number; y: number };
  camera(): Framing;
  setCamera(framing: Partial<Framing>): void;
  objects(): string[];
  cabinVertexCount(index: number): number;
  ghost(): string;
  hearth(): number[];
  look(): SceneLook;
}
/** The season and weather the scene shows, and how its light took them. */
export interface SceneLook {
  season: string;
  weather: string;
  rain: boolean;
  light: { sky: string; sun: number; moon: number; stars: boolean; glow: number; dusk: number };
}
// The casts vanish when Playwright sends each function to the page.
type Scene = { __cabin3d: Hook };

/** Client coordinates of a tile's centre on the ground. */
export const screenOf = (page: Page, code: string) =>
  page.evaluate((c) => (window as unknown as Scene).__cabin3d.screenOf(c), code);
/** Client coordinates of a point in the world. */
export const screenAt = (page: Page, x: number, height: number, z: number) =>
  page.evaluate(
    ([x, h, z]) => (window as unknown as Scene).__cabin3d.screenAt(x, h, z),
    [x, height, z],
  );
export const cameraOf = (page: Page) =>
  page.evaluate(() => (window as unknown as Scene).__cabin3d.camera());
export const setCamera = (page: Page, framing: Partial<Framing>) =>
  page.evaluate((f) => (window as unknown as Scene).__cabin3d.setCamera(f), framing);
/** What the scene shows, such as "L11 settler" or "P9 cabin south stage 1". */
export const objects = (page: Page) =>
  page.evaluate(() => (window as unknown as Scene).__cabin3d.objects());
export const cabinVertexCount = (page: Page, index = 0) =>
  page.evaluate((i) => (window as unknown as Scene).__cabin3d.cabinVertexCount(i), index);
/** The placement ghost, such as "P9 Cabin south allowed", or "" when none shows. */
export const ghost = (page: Page) =>
  page.evaluate(() => (window as unknown as Scene).__cabin3d.ghost());
export const hearth = (page: Page) =>
  page.evaluate(() => (window as unknown as Scene).__cabin3d.hearth());

export const look = (page: Page) =>
  page.evaluate(() => (window as unknown as Scene).__cabin3d.look());
/** Look down on the whole clearing, so every tile is on screen beside the panels. */
export const frameClearing = (page: Page) =>
  setCamera(page, { x: 8, z: 3.5, yaw: 0, pitch: 1.1, distance: 24 });
/** Point at a tile's centre with the mouse. */
export async function hoverTile(page: Page, code: string) {
  const at = await screenOf(page, code);
  await page.mouse.move(at.x, at.y);
}
/** Click a tile's centre with the mouse. */
export async function clickTile(page: Page, code: string) {
  const at = await screenOf(page, code);
  await page.mouse.click(at.x, at.y);
}
/** The settler's pose in the scene, such as "walk" or "idle". */
export const pose = (page: Page) =>
  page.evaluate(
    () =>
      (window as unknown as { __cabin3d: { detail(): { pose: string } } }).__cabin3d.detail().pose,
  );
/** Right-click a tile's centre, which walks the settler there. */
export async function rightClickTile(page: Page, code: string) {
  const at = await screenOf(page, code);
  await page.mouse.click(at.x, at.y, { button: "right" });
}
// --- The sound module's test hook -----------------------------------------------------------
// Tests name the sound requested, never audio nodes, so a sound can be redesigned freely.

export type SoundGroup = "wilderness" | "labour" | "cues";
/** One named sound the game asked for. */
export interface SoundRequest {
  name: string;
  group: SoundGroup;
  /** The player's mute setting silenced it. */
  muted: boolean;
  /** It was sent to the speakers: unmuted, after the first interaction, tab shown, under the cap. */
  audible: boolean;
  /** This hit's variation: playback rate, start delay in seconds and loudness. */
  pitch: number;
  delay: number;
  gain: number;
  /** Stereo position from -1 (left) to 1 (right), and the gain for distance from the camera. */
  pan: number;
  distance: number;
}
export interface SoundState {
  /** The first click or key press has unlocked audio. */
  started: boolean;
  /** The tab is hidden, so audio is paused. */
  paused: boolean;
  muted: boolean;
  /** The saved master and group volumes, from 0 to 1. */
  volumes: Record<SoundGroup | "master", number>;
  /** How loud each group reaches the speakers, after mute, volumes and ducking. */
  heard: Record<SoundGroup, number>;
  /** The wilderness level under labour: 1 when no labour sound plays. */
  wildernessDip: number;
  /** The settler is inside a cabin, so the outdoors is muffled. */
  muffled: boolean;
  /** Snow lies on the ground, so the wilderness is hushed. */
  hushed: boolean;
}
type SoundHook = {
  __cabinSound: { take(): SoundRequest[]; layers(): string[]; state(): SoundState };
};
/** The named sounds requested since the last call, oldest first. */
export const takeSounds = (page: Page) =>
  page.evaluate(() => (window as unknown as SoundHook).__cabinSound.take());
/** The wilderness layers running now. */
export const soundLayers = (page: Page) =>
  page.evaluate(() => (window as unknown as SoundHook).__cabinSound.layers());
export const soundState = (page: Page) =>
  page.evaluate(() => (window as unknown as SoundHook).__cabinSound.state());
/** Just the names of the sounds requested since the last read. */
export const soundNames = async (page: Page) => (await takeSounds(page)).map(({ name }) => name);

/** Stop the page's timers, so short-lived labels and animations hold still. */
export async function pausedClock(page: Page) {
  await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T12:01:00Z"));
}

/** Fell the tree on the settler's tile, then limb and buck it into two logs in one go. */
export async function fellTree(page: Page) {
  await action(page, /^Fell tree/);
  await action(page, /^Limb and buck 2 logs · 90 min/);
}

// Saved games. Many tests start from an edited save rather than playing up to the state they
// need: save the campaign in play, rewrite the stored save, then reload into it.

export type Point = { x: number; y: number };
export interface Site {
  kind: string;
  [field: string]: unknown;
}
/** One tile's record in a saved homestead. */
export interface Plot {
  site?: Site | null;
  timber: string | null;
  stock: Record<string, number>;
  rawStone?: number;
  looseStone?: number;
  worked?: number;
  [field: string]: unknown;
}
/** A saved homestead: the map, settler and work in progress. */
export interface Home {
  spring: { day: number; seeds: { turnip: number; squash: number } };
  rules?: string;
  daylight: number;
  clock?: string;
  position: Point;
  selected: Point;
  plots: Plot[];
  load: Record<string, number>;
  cabins: Record<string, unknown>[];
  tent?: unknown;
  [field: string]: unknown;
}
export interface CampaignSave {
  calendar?: string;
  market: { homestead: Home; coins: number; foodStock?: number; trapChecked?: boolean };
  rations?: { hungry: boolean; thirsty: boolean };
  unheated?: boolean;
  [field: string]: unknown;
}
export const saveKey = "the-cabin.first-winter";

/** A tile code such as "P9" as a point. */
export const at = (code: string): Point => ({
  x: code.charCodeAt(0) - "A".charCodeAt(0) - forestDepth,
  y: Number(code.slice(1)) - 1 - forestDepth,
});
export const plotAt = (home: Home, code: string) => home.plots[plotIndex(at(code))];
/** Put the settler on a tile. */
export function standAt(home: Home, code: string) {
  home.position = at(code);
  home.selected = at(code);
}
/** A cabin record at P9 facing south with its first stage's materials delivered. */
export const cabinRecord = (stage: number, fields: Record<string, unknown> = {}) => ({
  origin: at("P9"),
  facing: "south",
  delivered: { logs: 4, stone: 2 },
  stage,
  hearth: { fuel: 0, lit: false },
  ...fields,
});

export async function readSave(page: Page): Promise<CampaignSave> {
  const saved = await page.evaluate((k) => localStorage.getItem(k), saveKey);
  if (!saved) throw Error("Expected a First winter save");
  return JSON.parse(saved);
}
export async function editStoredSave(page: Page, edit: (save: CampaignSave) => void) {
  const save = await readSave(page);
  edit(save);
  await page.evaluate(
    ([k, value]) => localStorage.setItem(k, value),
    [saveKey, JSON.stringify(save)],
  );
}
export async function editStoredHome(page: Page, edit: (home: Home) => void) {
  await editStoredSave(page, (save) => edit(save.market.homestead));
}
export async function rewriteSave(page: Page, edit: (save: CampaignSave) => void) {
  await action(page, /^Save First winter/);
  await editStoredSave(page, edit);
  await page.reload();
}
export const rewriteHomestead = (page: Page, edit: (home: Home) => void) =>
  rewriteSave(page, (save) => edit(save.market.homestead));
export async function startFromSave(page: Page, edit: (home: Home) => void, url = "/") {
  await page.goto(url);
  await rewriteHomestead(page, edit);
}
