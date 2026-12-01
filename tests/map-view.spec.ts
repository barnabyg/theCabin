import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import {
  cameraOf,
  clickTile,
  objects,
  screenAt,
  screenOf,
  selectTile,
  setCamera,
  tile,
  walkTo,
} from "./controls";

// The map: a WebGL scene with a free camera. Assertions read DOM state and the scene's test
// hook, never pixels. Tile buttons are visually hidden, so the keyboard path focuses them
// and presses Enter.

async function hold(page: Page, key: string, ms = 250) {
  await page.keyboard.down(key);
  await page.waitForTimeout(ms);
  await page.keyboard.up(key);
}
const cabinAtK4 = async (page: Page) => (await objects(page)).find((o) => o.startsWith("K4 cabin"));

test.beforeEach(async ({ page }) => {
  await page.goto("/?build=cabin");
  await expect(page.locator("canvas.scene-3d")).toBeVisible();
});

test("draws the clearing in WebGL and keeps every tile button", async ({ page }) => {
  expect(
    await page
      .locator("canvas.scene-3d")
      .evaluate((c) => !!(c as HTMLCanvasElement).getContext("webgl2")),
  ).toBe(true);
  await expect(page.locator("#terrain canvas")).toHaveCount(1);
  await expect(page.locator("#tiles .cell")).toHaveCount(26 * 12);
  await expect(tile(page, "A1")).toHaveAttribute("aria-label", "A1");
  // Every starting tree, rock and gravel bar is in the scene, and the settler stands at G6:
  // 21 clearing trees and 16 more in the woodlot along the forest edge.
  const shown = await objects(page);
  expect(shown.filter((o) => !o.startsWith("Forest ") && o.endsWith(" tree"))).toHaveLength(37);
  expect(shown).toEqual(
    expect.arrayContaining(["E5 rock 2", "F3 rock 4", "L7 gravel 4", "O7 gravel 4", "G6 settler"]),
  );
  // Old links that asked for the 3D view still open the same map.
  await expect(page.getByRole("link", { name: "First winter" })).toHaveAttribute(
    "href",
    "?scenario=winter",
  );
  await page.goto("/?view=3d");
  await expect(page.locator("canvas.scene-3d")).toBeVisible();
  expect(await objects(page)).toContain("G6 settler");
});

test("selects tiles by keyboard through the hidden tile buttons", async ({ page }) => {
  await selectTile(page, "D4");
  await expect(page.locator("#tile-title")).toHaveText("Clearing");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "D4");
  await expect(tile(page, "D4")).toHaveAttribute("aria-pressed", "true");
});

test("hovers and clicks tiles and trees with the pointer until the tree is felled", async ({
  page,
}) => {
  const j6 = await screenOf(page, "J6");
  await page.mouse.move(j6.x, j6.y);
  await expect(page.locator("#plan-tip")).toHaveText("3 min walk");
  await expect(page.locator("#plan-tip")).toHaveAttribute("data-tile", "J6");
  await page.mouse.click(j6.x, j6.y);
  await expect(page.locator("#tile-title")).toHaveText("Clearing");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "J6");
  await expect(tile(page, "J6")).toHaveAttribute("aria-pressed", "true");

  // High in the D4 pine's crown the ground behind lies in D3, but the tree selects its own tile.
  const crown = await screenAt(page, 3.5, 1, 3.72);
  await page.mouse.click(crown.x, crown.y);
  await expect(page.locator("#tile-title")).toHaveText("Clearing");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "D4");
  await expect(page.locator("#inspect")).toContainText("Tree");

  await page.mouse.move(5, 5);
  await expect(page.locator("#plan-tip")).toBeHidden();

  // Once felled, the same spot reaches the ground behind.
  await page.getByRole("button", { name: /^Walk here/ }).click();
  await page.getByRole("button", { name: /^Fell tree/ }).click();
  await walkTo(page, "G6");
  const after = await screenAt(page, 3.5, 1, 3.72);
  await page.mouse.click(after.x, after.y);
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "D3");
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
  await expect(page.locator("#tile-title")).toHaveText("Clearing");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "G6");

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
  await expect(page.locator("#message")).toHaveText("Walked to the clearing");
  expect(await objects(page)).toContain("H6 settler");

  const before = await cameraOf(page);
  await hold(page, "d");
  await hold(page, "w");
  const after = await cameraOf(page);
  expect(after.x).toBeGreaterThan(before.x);
  expect(after.z).toBeLessThan(before.z);
  expect(await objects(page)).toContain("H6 settler");
  await expect(page.locator("#tile-title")).toHaveText("Clearing");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "H6");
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
  await clickTile(page, "K5");
  await expect(page.locator("#message")).toHaveText("Cabin footprint reserved.");
  expect((await objects(page)).some((o) => /^\w\d cabin south stage 0$/.test(o))).toBe(true);
});

test("pointer picking stays aligned with the ground after the window resizes", async ({ page }) => {
  await page.getByRole("button", { name: "Hide panels" }).click();
  for (const width of [2560, 1440, 680]) {
    await page.setViewportSize({ width, height: width === 2560 ? 1440 : 980 });
    // Frame the whole clearing so its corner tiles are on screen.
    await setCamera(page, { x: 8, z: 3.5, distance: 26, yaw: 0, pitch: 0.9 });
    for (const code of ["A1", "P1", "A7", "P7"]) {
      await clickTile(page, code);
      await expect(tile(page, code)).toHaveAttribute("aria-pressed", "true");
    }
  }
  await page.getByRole("button", { name: /^Build menu/ }).click();
  await clickTile(page, "E5");
  await expect(page.locator("#plan-menu")).toHaveAttribute("data-origin", "D4");
  await clickTile(page, "L5");
  await expect(page.locator("#inspect")).toContainText("Blueprint");
  await selectTile(page, "D4");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "D4");
  await expect(page.locator("#clock")).toHaveText("10h 19m");
});

test("the QHD clearing fills the window and keeps its controls in view", async ({ page }) => {
  await page.setViewportSize({ width: 2560, height: 1440 });
  const board = await page.locator(".board").boundingBox();
  const notes = await page.locator("#field-notes").boundingBox();
  if (!board || !notes) throw new Error("The map and Field Notes must be visible");
  expect(board.width).toBeGreaterThan(2300);
  expect(board.y + board.height).toBeGreaterThan(1430);
  expect(board.width).toBeCloseTo(2560, 0);
  // Field Notes float over the east edge of the clearing.
  expect(notes.x).toBeGreaterThan(board.x + board.width / 2);
  expect(notes.x + notes.width).toBeLessThanOrEqual(2560);
  await expect(page.locator("#walk-controls")).toBeInViewport({ ratio: 1 });
  await page.getByRole("button", { name: "Build menu" }).click();
  await expect(page.locator("#placement-controls")).toBeInViewport({ ratio: 1 });
});

test("the cabin opens on entry and restores its roof on exit", async ({ page }) => {
  await page.goto("/?scenario=market");
  await expect.poll(() => cabinAtK4(page)).toBe("K4 cabin south stage 5");
  await walkTo(page, "K4");
  await expect.poll(() => cabinAtK4(page)).toBe("K4 cabin south stage 5, cutaway");
  await page.keyboard.press("ArrowUp");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "K3");
  await expect.poll(() => cabinAtK4(page)).toBe("K4 cabin south stage 5");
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
  test("shows its walled cabin and piles", async ({ page }) => {
    await page.goto("/?scenario=harvest&rules=quick");
    await expect(page.locator("#scenario-title")).toHaveText("First harvest");
    // The settler stands inside the walls, so the cabin shows its cutaway. One delivered log
    // waits for the roof.
    await expect
      .poll(() => objects(page))
      .toContain("K4 cabin south stage 2, cutaway, logs piled 1");
    expect(await objects(page)).toContain("K4 settler");
  });
});
