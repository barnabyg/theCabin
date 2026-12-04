import { expect, test, type Page } from "@playwright/test";
import { action, cameraOf, clickTile, hoverTile, screenOf } from "./controls";

// Screen distance between the centres of two neighbouring tiles.
async function tileSpan(page: Page, a: string, b: string) {
  const [p, q] = [await screenOf(page, a), await screenOf(page, b)];
  return Math.hypot(q.x - p.x, q.y - p.y);
}

test("the opening view frames the settler's rows and zooms out to the whole clearing", async ({
  page,
}) => {
  await page.goto("/?rules=quick");
  const board = await page.locator(".board").boundingBox();
  if (!board) throw new Error("Map is hidden");
  const home = await cameraOf(page);
  const settler = await tileSpan(page, "L11", "M11");
  const zoomOut = page.getByRole("button", { name: "Zoom out" });
  while (await zoomOut.isEnabled()) await zoomOut.dispatchEvent("click");
  // At the default zoom a tile is wider than at the whole view.
  expect(settler / (await tileSpan(page, "L11", "M11"))).toBeGreaterThan(1.4);
  // The whole view shows every corner of the clearing on the board.
  for (const name of ["F12", "U12", "F6", "U6"]) {
    const p = await screenOf(page, name);
    expect(p.x).toBeGreaterThanOrEqual(board.x);
    expect(p.x).toBeLessThanOrEqual(board.x + board.width);
    expect(p.y).toBeGreaterThanOrEqual(board.y);
    expect(p.y).toBeLessThanOrEqual(board.y + board.height);
  }
  await page.getByRole("button", { name: "Reset view" }).click();
  expect(await cameraOf(page)).toEqual(home);
  expect(await tileSpan(page, "L11", "M11")).toBeCloseTo(settler, 0);
});

test("the wheel zooms toward the pointer and keeps the ground under it", async ({ page }) => {
  await page.goto("/?rules=quick");
  const home = await cameraOf(page);
  const before = await screenOf(page, "J10");
  await page.mouse.move(before.x, before.y);
  await expect(page.locator("#plan-tip")).toHaveAttribute("data-tile", "J10");
  await page.mouse.wheel(0, -400);
  await expect.poll(async () => (await cameraOf(page)).distance).toBeLessThan(home.distance / 1.5);
  // The pointer still rests on J10.
  await page.mouse.move(before.x + 1, before.y);
  await expect(page.locator("#plan-tip")).toHaveAttribute("data-tile", "J10");
  await page.keyboard.press("-");
  await page.keyboard.press("+");
  await page.keyboard.press("0");
  expect(await cameraOf(page)).toEqual(home);
});

test("dragging pans the map, keeps the grabbed ground under the pointer and selects nothing", async ({
  page,
}) => {
  await page.goto("/?rules=quick");
  const title = page.locator("#tile-title");
  await expect(title).toHaveAttribute("data-tile", "L11");
  const before = await screenOf(page, "L10");
  await page.mouse.move(before.x, before.y);
  await page.mouse.down();
  await page.mouse.move(before.x - 60, before.y - 20, { steps: 6 });
  await page.mouse.move(before.x - 120, before.y - 30, { steps: 6 });
  await page.mouse.up();
  const after = await screenOf(page, "L10");
  expect(after.x).toBeCloseTo(before.x - 120, -1);
  expect(after.y).toBeCloseTo(before.y - 30, -1);
  await expect(title).toHaveAttribute("data-tile", "L11");
  // A plain click after the drag still selects.
  await clickTile(page, "L10");
  await expect(title).toHaveAttribute("data-tile", "L10");
});

test("a cabin can be placed by pointer while zoomed in", async ({ page }) => {
  await page.goto("/?rules=quick");
  await page.getByRole("button", { name: "Zoom in" }).click();
  await action(page, /^Build menu/);
  await hoverTile(page, "Q10");
  await expect(page.locator("#plan-menu")).toHaveAttribute("data-origin", "P9");
  await clickTile(page, "Q10");
  await expect(page.locator("#plan-menu")).toBeHidden();
  await expect(page.locator("#inspect")).toContainText("Blueprint");
});
