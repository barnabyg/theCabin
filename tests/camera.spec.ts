import { expect, test, type Page } from "@playwright/test";
import { action, wholeMap } from "./controls";

const tile = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function box(page: Page, name: string) {
  const bounds = await tile(page, name).boundingBox();
  if (!bounds) throw new Error(`${name} is hidden`);
  return bounds;
}

// Name the tile button under a point on the page, as the pointer would hit it.
const tileAt = (page: Page, x: number, y: number) =>
  page.evaluate(
    ([x, y]) => document.elementFromPoint(x, y)?.getAttribute("aria-label") ?? null,
    [x, y],
  );

test("the opening view frames the settler's rows and zooms out to the whole clearing", async ({
  page,
}) => {
  await page.goto("/");
  const board = await page.locator(".board").boundingBox();
  if (!board) throw new Error("Map is hidden");
  const settler = await box(page, "G6");
  // At the default zoom a tile is wider than at the whole view.
  await wholeMap(page);
  const whole = await box(page, "G6");
  expect(settler.width / whole.width).toBeGreaterThan(1.4);
  // The whole view shows both ends of the near row without scrolling.
  for (const name of ["A7", "P7", "A1", "P1"]) {
    const b = await box(page, name);
    expect(b.x).toBeGreaterThanOrEqual(board.x - 1);
    expect(b.x + b.width).toBeLessThanOrEqual(board.x + board.width + 1);
  }
  await page.getByRole("button", { name: "Reset view" }).click();
  expect((await box(page, "G6")).width).toBeCloseTo(settler.width, 0);
});

test("the wheel zooms toward the pointer and keeps the ground under it", async ({ page }) => {
  await page.goto("/");
  await wholeMap(page);
  const before = await box(page, "E5");
  const x = before.x + before.width / 2,
    y = before.y + before.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, -400);
  await expect.poll(async () => (await box(page, "E5")).width).toBeGreaterThan(before.width * 1.5);
  expect(await tileAt(page, x, y)).toBe("E5");
  await page.keyboard.press("-");
  await page.keyboard.press("+");
  await page.keyboard.press("0");
  expect(await tileAt(page, x, y)).not.toBeNull();
});

test("dragging pans the map without selecting a tile", async ({ page }) => {
  await page.goto("/");
  const title = page.locator("#tile-title");
  await expect(title).toContainText("G6");
  const before = await box(page, "G5");
  const x = before.x + before.width / 2,
    y = before.y + before.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 60, y - 20, { steps: 6 });
  await page.mouse.move(x - 120, y - 30, { steps: 6 });
  await page.mouse.up();
  const after = await box(page, "G5");
  expect(after.x).toBeCloseTo(before.x - 120, -1);
  expect(after.y).toBeCloseTo(before.y - 30, -1);
  await expect(title).toContainText("G6");
  // A plain click after the drag still selects.
  await tile(page, "G5").click();
  await expect(title).toContainText("G5");
});

test("a cabin can be placed by pointer while zoomed in", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Zoom in" }).click();
  await action(page, /^Build menu/);
  const front = tile(page, "L5");
  await front.hover();
  await expect(page.locator("#plan-menu")).toContainText("Footprint · K4");
  await front.click();
  await expect(page.locator("#plan-menu")).toBeHidden();
  await expect(page.locator("#inspect")).toContainText("Blueprint · K4");
});
