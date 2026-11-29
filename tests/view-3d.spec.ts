import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";

// The opt-in 3D view (?view=3d). Assertions read DOM state and the scene's test hook,
// never pixels. Tile buttons are visually hidden there, so the keyboard path focuses
// them and presses Enter.

interface Framing {
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  distance: number;
}
type Hook = {
  screenOf(code: string): { x: number; y: number };
  screenAt(x: number, height: number, z: number): { x: number; y: number };
  camera(): Framing;
  objects(): string[];
  route(): boolean;
};
declare global {
  interface Window {
    __cabin3d?: Hook;
  }
}

const screenOf = (page: Page, code: string) =>
  page.evaluate((c) => window.__cabin3d?.screenOf(c) ?? { x: 0, y: 0 }, code);
const cameraOf = (page: Page) => page.evaluate(() => window.__cabin3d?.camera() ?? ({} as Framing));
const objects = (page: Page) => page.evaluate(() => window.__cabin3d?.objects() ?? []);
const tile = (page: Page, code: string) => page.getByRole("button", { name: code, exact: true });
async function hold(page: Page, key: string, ms = 250) {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/?view=3d");
  await expect(page.locator("canvas.scene-3d")).toBeVisible();
});

test("draws the clearing in WebGL and keeps every tile button", async ({ page }) => {
  expect(
    await page
      .locator("canvas.scene-3d")
      .evaluate((c) => !!(c as HTMLCanvasElement).getContext("webgl2")),
  ).toBe(true);
  await expect(page.locator("#tiles .cell")).toHaveCount(16 * 7);
  await expect(tile(page, "A1")).toHaveAttribute("aria-label", "A1");
  // Every starting tree and rock is in the scene, and the settler stands at G6.
  const shown = await objects(page);
  expect(shown.filter((o) => o.endsWith(" tree"))).toHaveLength(21);
  expect(shown).toEqual(expect.arrayContaining(["E5 rock 2", "F3 rock 4", "G6 settler"]));
  // Scenario links keep the 3D view.
  await expect(page.getByRole("link", { name: "First winter" })).toHaveAttribute("href", /view=3d/);
});

test("selects tiles by keyboard through the hidden tile buttons", async ({ page }) => {
  await tile(page, "D4").focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#tile-title")).toHaveText("Wooded site · D4");
  await expect(tile(page, "D4")).toHaveAttribute("aria-pressed", "true");
});

test("hovers and clicks tiles and trees with the pointer", async ({ page }) => {
  const j6 = await screenOf(page, "J6");
  await page.mouse.move(j6.x, j6.y);
  await expect(page.locator("#plan-tip")).toHaveText("J6 · 3 min walk");
  expect(await page.evaluate(() => window.__cabin3d?.route())).toBe(true);
  await page.mouse.click(j6.x, j6.y);
  await expect(page.locator("#tile-title")).toHaveText("Clearing · J6");
  await expect(tile(page, "J6")).toHaveAttribute("aria-pressed", "true");

  // High in the D4 pine's crown the ground behind lies in D3, but the tree selects its own tile.
  const crown = await page.evaluate(() => window.__cabin3d?.screenAt(3.5, 1, 3.72));
  if (!crown) throw Error("Missing 3D test hook");
  await page.mouse.click(crown.x, crown.y);
  await expect(page.locator("#tile-title")).toHaveText("Wooded site · D4");
  await expect(page.locator("#inspect")).toContainText("Tree");

  await page.mouse.move(5, 5);
  await expect(page.locator("#plan-tip")).toBeHidden();
});

test("a drag pans instead of selecting", async ({ page }) => {
  const before = await cameraOf(page);
  const j6 = await screenOf(page, "J6");
  await page.mouse.move(j6.x, j6.y);
  await page.mouse.down();
  await page.mouse.move(j6.x - 120, j6.y + 60, { steps: 6 });
  await page.mouse.up();
  const after = await cameraOf(page);
  expect(after.x).toBeGreaterThan(before.x + 1);
  await expect(page.locator("#tile-title")).toHaveText("Clearing · G6");

  await page.mouse.move(j6.x, j6.y);
  await page.mouse.down({ button: "right" });
  await page.mouse.move(j6.x + 100, j6.y - 40, { steps: 5 });
  await page.mouse.up({ button: "right" });
  const turned = await cameraOf(page);
  expect(turned.yaw).toBeLessThan(after.yaw);
  expect(turned.pitch).toBeLessThan(after.pitch);
});

test("arrow keys walk the settler while WASD pans the camera", async ({ page }) => {
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#message")).toHaveText("Walked to H6");
  expect(await objects(page)).toContain("H6 settler");

  const before = await cameraOf(page);
  await hold(page, "d");
  await hold(page, "w");
  const after = await cameraOf(page);
  expect(after.x).toBeGreaterThan(before.x);
  expect(after.z).toBeLessThan(before.z);
  expect(await objects(page)).toContain("H6 settler");
  await expect(page.locator("#tile-title")).toHaveText("Clearing · H6");
});

test("rotates, tilts and zooms within limits, and Home resets", async ({ page }) => {
  const home = await cameraOf(page);
  await hold(page, "q");
  await hold(page, "r");
  const turned = await cameraOf(page);
  expect(turned.yaw).toBeGreaterThan(home.yaw);
  expect(turned.pitch).toBeGreaterThan(home.pitch);
  await hold(page, "e");
  await hold(page, "f");
  const back = await cameraOf(page);
  expect(back.yaw).toBeLessThan(turned.yaw);
  expect(back.pitch).toBeLessThan(turned.pitch);

  const zoomIn = page.getByRole("button", { name: "Zoom in" });
  const zoomOut = page.getByRole("button", { name: "Zoom out" });
  await zoomIn.click();
  expect((await cameraOf(page)).distance).toBeCloseTo(home.distance / 1.25);
  // Software WebGL on CI makes each actionability check wait on slow frames, so
  // dispatch the remaining clicks directly; the buttons disable at their limits.
  while (await zoomIn.isEnabled()) await zoomIn.dispatchEvent("click");
  expect((await cameraOf(page)).distance).toBe(3);
  while (await zoomOut.isEnabled()) await zoomOut.dispatchEvent("click");
  expect((await cameraOf(page)).distance).toBe(55);

  const centre = await screenOf(page, "H4");
  await page.mouse.move(centre.x, centre.y);
  await page.mouse.wheel(0, -400);
  await expect.poll(async () => (await cameraOf(page)).distance).toBeLessThan(55);

  await page.keyboard.press("Home");
  expect(await cameraOf(page)).toEqual(home);
  await hold(page, "r", 1500);
  expect((await cameraOf(page)).pitch).toBe(1.5);
  await page.getByRole("button", { name: "Reset view" }).click();
  expect(await cameraOf(page)).toEqual(home);
});

test("placement clicks still place a cabin", async ({ page }) => {
  await page.getByRole("button", { name: /^Build menu/ }).click();
  const k5 = await screenOf(page, "K5");
  await page.mouse.click(k5.x, k5.y);
  await expect(page.locator("#message")).toHaveText("Cabin footprint reserved.");
  expect((await objects(page)).some((o) => /^\w\d cabin south stage 0$/.test(o))).toBe(true);
});

test.describe("a saved spring day", () => {
  const value = readFileSync("tests/fixtures/v1-cabin-walls.json", "utf8");
  test.use({
    storageState: async ({ baseURL }, use) => {
      if (!baseURL) throw Error("Browser tests require a game URL");
      await use({
        cookies: [],
        origins: [{ origin: baseURL, localStorage: [{ name: "the-cabin.first-harvest", value }] }],
      });
    },
  });
  test("shows its walled cabin and piles in 3D", async ({ page }) => {
    await page.goto("/?scenario=harvest&view=3d");
    await expect(page.locator("#scenario-title")).toHaveText("First harvest");
    // The settler stands inside the walls, so the cabin shows its cutaway. One delivered log
    // waits for the roof.
    await expect
      .poll(() => objects(page))
      .toContain("K4 cabin south stage 2, cutaway, logs piled 1");
    expect(await objects(page)).toContain("K4 settler");
  });
});

test("the canvas view stays the default", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#terrain canvas")).toHaveCount(1);
  await expect(page.locator("canvas.scene-3d")).toHaveCount(0);
  expect(await page.evaluate(() => "__cabin3d" in window)).toBe(false);
});
