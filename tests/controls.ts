import { type Page, test } from "@playwright/test";
import { daylightOn, harvestAlmanac } from "../src/calendar";
import { Spring } from "../src/spring";
import { saveKey, snapshot } from "../src/spring-save";
import { Homestead } from "../src/world";
export const action = (page: Page, name: RegExp) => page.getByRole("button", { name }).click();
// Building cards toggle, so choose one only when it is not already placing.
export async function chooseBuilding(page: Page, kind: string) {
  const card = page.locator("#build-bar").getByRole("button", { name: kind, exact: true });
  if ((await card.getAttribute("aria-pressed")) !== "true") await card.click();
}
/** A tile's button, such as "D4". It is visually hidden and takes no pointer input. */
export const tile = (page: Page, code: string) =>
  page.getByRole("button", { name: code, exact: true });
/** Choose a tile the keyboard way: focus its hidden button and press Enter. */
/**
 * In placement, point the cabin's door at a tile the keyboard way, by focusing it. A south door
 * at L5 puts the cabin on the open ground at K4; at E5, on the wooded ground at D4.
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
  await pointDoorAt(page, "L5");
  await action(page, /^Reserve footprint/);
}

// --- The scene's test hook ------------------------------------------------------------------
// Assertions read DOM state and `window.__cabin3d`, never pixels.

export interface Framing {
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
/** What the scene shows, such as "G6 settler" or "K4 cabin south stage 1". */
export const objects = (page: Page) =>
  page.evaluate(() => (window as unknown as Scene).__cabin3d.objects());
export const cabinVertexCount = (page: Page, index = 0) =>
  page.evaluate((i) => (window as unknown as Scene).__cabin3d.cabinVertexCount(i), index);
/** The placement ghost, such as "K4 Cabin south allowed", or "" when none shows. */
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
/** Stop the page's timers, so short-lived labels and animations hold still. */
export async function pausedClock(page: Page) {
  await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T12:01:00Z"));
}

/** Fell the tree on the settler's tile, then limb and buck it into two logs in one go. */
export async function fellTree(page: Page) {
  await action(page, /^Fell tree/);
  await action(page, /^Limb and buck · 2 logs · Finish/);
}

// Saved games. Many tests start from an edited save rather than playing up to the state they
// need: save the scenario in play, rewrite the stored save, then reload into it.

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
/** A saved homestead: the whole First harvest save, and the homestead in the others. */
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
export interface MarketSave {
  homestead: Home;
  [field: string]: unknown;
}
export interface CampaignSave {
  calendar?: string;
  market: { homestead: Home; coins: number; foodStock?: number; trapChecked?: boolean };
  rations?: { hungry: boolean; thirsty: boolean };
  unheated?: boolean;
  [field: string]: unknown;
}
interface SaveOf {
  harvest: Home;
  market: MarketSave;
  winter: CampaignSave;
}
export type Scenario = keyof SaveOf;

/** Each scenario's save: where it is stored, the button that writes it, and its homestead. */
export const saves: {
  [S in Scenario]: { key: string; button: RegExp; homestead: (save: SaveOf[S]) => Home };
} = {
  harvest: { key: "the-cabin.first-harvest", button: /^Save spring day/, homestead: (s) => s },
  market: {
    key: "the-cabin.market-day",
    button: /^Save market day/,
    homestead: (s) => s.homestead,
  },
  winter: {
    key: "the-cabin.first-winter",
    button: /^Save First winter/,
    homestead: (s) => s.market.homestead,
  },
};

/** A tile code such as "K4" as a point. */
export const at = (code: string): Point => ({
  x: code.charCodeAt(0) - 65,
  y: Number(code.slice(1)) - 1,
});
/** Where a tile's record sits in a saved homestead's plots, which run row by row. */
export const plotIndex = (code: string) => {
  const { x, y } = at(code);
  return y * 16 + x;
};
export const plotAt = (home: Home, code: string) => home.plots[plotIndex(code)];
/** Put the settler on a tile. */
export function standAt(home: Home, code: string) {
  home.position = at(code);
  home.selected = at(code);
}
/** A cabin record at K4 facing south with its first stage's materials delivered. */
export const cabinRecord = (stage: number, fields: Record<string, unknown> = {}) => ({
  origin: at("K4"),
  facing: "south",
  delivered: { logs: 4, stone: 2 },
  stage,
  hearth: { fuel: 0, lit: false },
  ...fields,
});

/** A scenario's save as stored in the page. */
export async function readSave<S extends Scenario>(page: Page, scenario: S): Promise<SaveOf[S]> {
  const { key } = saves[scenario];
  return JSON.parse((await page.evaluate((k) => localStorage.getItem(k), key)) ?? "{}");
}
/** Read a scenario's stored save, let `edit` rewrite it and store it again. */
export async function editStoredSave<S extends Scenario>(
  page: Page,
  scenario: S,
  edit: (save: SaveOf[S]) => void,
) {
  const { key } = saves[scenario];
  const save = await readSave(page, scenario);
  edit(save);
  await page.evaluate(([k, value]) => localStorage.setItem(k, value), [key, JSON.stringify(save)]);
}
/** Save the scenario in play, let `edit` rewrite the save and reload into it. */
export async function rewriteSave<S extends Scenario>(
  page: Page,
  scenario: S,
  edit: (save: SaveOf[S]) => void,
) {
  await action(page, saves[scenario].button);
  await editStoredSave(page, scenario, edit);
  await page.reload();
}
/** Save the scenario in play, let `edit` rewrite its homestead and reload into it. */
export const rewriteHomestead = <S extends Scenario>(
  page: Page,
  scenario: S,
  edit: (home: Home) => void,
) => rewriteSave(page, scenario, (save) => edit(saves[scenario].homestead(save)));
/** Open a scenario, save it, let `edit` rewrite its homestead and reload into it. */
export async function startFromSave(
  page: Page,
  scenario: Scenario,
  edit: (home: Home) => void,
  url = `/?scenario=${scenario}`,
) {
  if (scenario === "harvest") await openLegacyHarvest(page, url);
  else await page.goto(url);
  await rewriteHomestead(page, scenario, edit);
}

/** Start a browser check with a day-one save from before First harvest was retired. */
export async function openLegacyHarvest(page: Page, url = "/?scenario=harvest") {
  const origin = test.info().project.use.baseURL;
  if (!origin) throw Error("Browser tests require a game URL");
  const home = new Homestead();
  home.rules = "realistic";
  home.daylight = daylightOn(harvestAlmanac, 1);
  const value = JSON.stringify(snapshot(home, new Spring()));
  await page.context().setStorageState({
    cookies: [],
    origins: [{ origin, localStorage: [{ name: saveKey, value }] }],
  });
  await page.goto(url);
}
