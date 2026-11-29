import { expect, type Page, test } from "@playwright/test";
import { action } from "./controls";

// Placing and building in the 3D view (?view=3d). Assertions read DOM state and the scene's
// test hook, never pixels. Tile buttons are visually hidden there, so the keyboard path
// focuses them and presses Enter.

interface Framing {
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  distance: number;
}
interface BuildHook {
  screenOf(code: string): { x: number; y: number };
  camera(): Framing;
  setCamera(framing: Partial<Framing>): void;
  objects(): string[];
  ghost(): string;
}
// The view's test hook. The casts vanish when Playwright sends each function to the page.
type Scene = { __cabin3d: BuildHook };
const screenOf = (page: Page, code: string) =>
  page.evaluate((c) => (window as unknown as Scene).__cabin3d.screenOf(c), code);
const ghost = (page: Page) => page.evaluate(() => (window as unknown as Scene).__cabin3d.ghost());
const objects = (page: Page) =>
  page.evaluate(() => (window as unknown as Scene).__cabin3d.objects());
const cameraOf = (page: Page) =>
  page.evaluate(() => (window as unknown as Scene).__cabin3d.camera());
const setCamera = (page: Page, framing: Partial<Framing>) =>
  page.evaluate((f) => (window as unknown as Scene).__cabin3d.setCamera(f), framing);

const cabinAtK4 = async (page: Page) => (await objects(page)).find((o) => o.startsWith("K4 cabin"));
const tip = (page: Page) => page.locator("#plan-tip");
async function selectTile(page: Page, code: string) {
  await page.getByRole("button", { name: code, exact: true }).focus();
  await page.keyboard.press("Enter");
}
async function walkTo(page: Page, code: string) {
  await selectTile(page, code);
  const walk = page.getByRole("button", { name: /^Walk here/ });
  if (await walk.count()) await walk.click();
}
async function hoverTile(page: Page, code: string) {
  const at = await screenOf(page, code);
  await page.mouse.move(at.x, at.y);
}
async function pausedClock(page: Page) {
  await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T12:01:00Z"));
}
// Fell the tree at D4 and carry two of its logs, or the two left, to the cabin.
async function deliverLogs(page: Page) {
  await walkTo(page, "D4");
  const fell = page.getByRole("button", { name: /^Fell tree/ });
  if (await fell.count()) await fell.click();
  await action(page, /^Pick up logs/);
  await walkTo(page, "K4");
  await action(page, /^Deliver materials/);
}
async function deliverStone(page: Page) {
  await walkTo(page, "E5");
  await action(page, /^Work rock with pickaxe/);
  await action(page, /^Pick up stone/);
  await walkTo(page, "K4");
  await action(page, /^Deliver materials/);
}

test("the placement ghost follows the pointer, shows why a site is blocked and turns", async ({
  page,
}) => {
  await page.goto("/?view=3d");
  await expect(page.locator("canvas.scene-3d")).toBeVisible();
  await action(page, /^Build menu/);
  // Pointing at the doorway tile anchors the footprint as the canvas view does.
  await hoverTile(page, "K5");
  await expect.poll(() => ghost(page)).toBe("J4 Cabin south allowed");
  await expect(tip(page)).toHaveText("Click to place");
  await expect(tip(page)).not.toHaveClass(/blocked/);
  await expect(page.locator("#plan-menu")).toContainText("Footprint · J4 · 3 × 2 tiles");

  await hoverTile(page, "D5");
  await expect.poll(() => ghost(page)).toBe("C4 Cabin south blocked");
  await expect(tip(page)).toHaveText("C4 · Tree · +2 more");
  await expect(tip(page)).toHaveClass(/blocked/);
  await expect(page.getByRole("button", { name: /^Reserve footprint/ })).toBeDisabled();

  // R turns the plan instead of tilting the camera; the Rotate button turns it back.
  const pitch = (await cameraOf(page)).pitch;
  await page.keyboard.press("r");
  await expect.poll(() => ghost(page)).toMatch(/ Cabin east /);
  expect((await cameraOf(page)).pitch).toBe(pitch);
  await action(page, /^Rotate/);
  await expect.poll(() => ghost(page)).toMatch(/ Cabin south /);

  // Off the map only the ground outline stays.
  await hoverTile(page, "K5");
  await expect.poll(() => ghost(page)).toBe("J4 Cabin south allowed");
  await page.mouse.move(5, 5);
  await expect.poll(() => ghost(page)).toMatch(/ outline$/);
  await expect(tip(page)).toBeHidden();
});

test("places a cabin from a turned and tilted camera", async ({ page }) => {
  await page.goto("/?view=3d");
  await expect(page.locator("canvas.scene-3d")).toBeVisible();
  await action(page, /^Build menu/);
  // Look back from the north-east, high over the clearing.
  await setCamera(page, { x: 9, z: 4, yaw: 2.6, pitch: 1.05, distance: 15 });
  await hoverTile(page, "K5");
  await expect.poll(() => ghost(page)).toBe("J4 Cabin south allowed");
  await page.keyboard.press("r");
  await expect.poll(() => ghost(page)).toMatch(/^\w\d Cabin east allowed$/);
  const planned = (await ghost(page)).split(" ")[0];
  const at = await screenOf(page, "K5");
  await page.mouse.click(at.x, at.y);
  await expect(page.locator("#message")).toHaveText("Cabin footprint reserved.");
  await expect.poll(() => ghost(page)).toBe("");
  expect(await objects(page)).toContain(`${planned} cabin east stage 0`);
});

test("builds a cabin: piles grow and shrink, each stage rises and the progress label keeps up", async ({
  page,
}) => {
  await pausedClock(page);
  await page.goto("/?view=3d");
  await action(page, /^Build menu/);
  await action(page, /^Open site/);
  await action(page, /^Reserve footprint/);
  const label = page.locator('.scene-labels .site-progress[data-site="K4"]');
  await expect(label).toHaveAttribute("data-text", "Stage 1/5 · 0/1 logs · 0/1 stone");
  await expect(label).toHaveCSS("pointer-events", "none");
  await expect(page.locator(".scene-labels")).toHaveAttribute("aria-hidden", "true");
  // The canvas view's labels stay out of the hidden tile plane.
  await expect(page.locator("#tiles .site-progress")).toHaveCount(0);
  expect(await objects(page)).toContain("K4 cabin south stage 0");

  await deliverLogs(page);
  expect(await cabinAtK4(page)).toBe("K4 cabin south stage 0, logs piled 2");
  await expect(label).toHaveAttribute("data-text", "Stage 1/5 · 1/1 logs · 0/1 stone");
  await deliverStone(page);
  expect(await cabinAtK4(page)).toBe("K4 cabin south stage 0, logs piled 2, stone piled 2");
  await expect(label).toHaveAttribute("data-text", "Stage 1/5 · ready to build");
  await expect(label).toHaveClass(/ready/);
  // Let the felled tree finish falling.
  await page.clock.runFor(1000);

  await action(page, /^Set footings and sills/);
  await expect(page.locator("#terrain")).toHaveAttribute("data-effects", "rise");
  // The settler stands inside the sills, so the cabin shows its cutaway.
  expect(await cabinAtK4(page)).toBe(
    "K4 cabin south stage 1, cutaway, logs piled 1, stone piled 1",
  );
  await expect(label).toHaveAttribute("data-text", "Stage 2/5 · 1/2 logs");
  await page.clock.runFor(1000);
  await expect(page.locator("#terrain")).toHaveAttribute("data-effects", "");

  await deliverLogs(page);
  await action(page, /^Raise wall posts/);
  await expect(page.locator("#terrain")).toHaveAttribute("data-effects", "rise");
  await page.clock.runFor(1000);
  for (const stage of [/^Frame and shingle roof/, /^Daub joints/, /^Build hearth/])
    await action(page, stage);
  await expect(page.locator("#inspect")).toContainText("Stone hearth ready");
  expect(await cabinAtK4(page)).toBe("K4 cabin south stage 5, cutaway");
  // A finished cabin needs no progress label.
  await expect(label).toHaveCount(0);
});

test("reserves and clears the wooded site, then hands over to the cabin guide", async ({
  page,
}) => {
  await page.goto("/?view=3d");
  await action(page, /^Build menu/);
  await action(page, /^Wooded site/);
  await expect.poll(() => ghost(page)).toBe("D4 Cabin south blocked");
  await action(page, /^Reserve and clear/);
  await expect(page.locator("#haul")).toContainText("Clearing · Cabin site D4");
  await expect.poll(() => ghost(page)).toBe("");
  // The blueprint marks the tiles still to clear until the settler has cleared them.
  expect((await objects(page)).some((o) => o.startsWith("D4 cabin south stage 0, clear "))).toBe(
    true,
  );
  await expect(page.locator("#haul")).toBeHidden({ timeout: 60_000 });
  await expect(page.locator("#message")).toContainText("Cabin site D4 cleared");
  expect(await objects(page)).toContain("D4 cabin south stage 0");
});

test("places an outbuilding with its own ghost and progress label", async ({ page }) => {
  await page.goto("/?scenario=harvest&view=3d");
  await action(page, /^Build menu/);
  await action(page, /^Well$/);
  await hoverTile(page, "H6");
  await expect.poll(() => ghost(page)).toBe("H6 Well allowed");
  await expect(tip(page)).toHaveText("Click to place");
  const at = await screenOf(page, "H6");
  await page.mouse.click(at.x, at.y);
  await expect.poll(() => ghost(page)).toBe("");
  await expect(page.locator('.scene-labels .site-progress[data-site="H6"]')).toHaveAttribute(
    "data-text",
    "0/4 stone",
  );
  expect(await objects(page)).toContain("H6 well blueprint 0");
});
