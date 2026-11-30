import type { Page } from "@playwright/test";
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
