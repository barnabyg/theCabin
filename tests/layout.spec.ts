import { expect, test, type Page } from "@playwright/test";
import { screenAt, selectTile } from "./controls";

async function bounds(page: Page, selector: string) {
  const box = await page.locator(selector).boundingBox();
  if (!box) throw new Error(`${selector} is hidden`);
  return box;
}

const overlaps = (
  a: { x: number; y: number; width: number; height: number },
  b: { x: number; y: number; width: number; height: number },
) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test("the homestead fills a 1280 × 720 window under a slim top bar", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/");
  const scroll = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth,
    height: document.documentElement.scrollHeight,
  }));
  expect(scroll).toEqual({ width: 1280, height: 720 });
  const bar = await bounds(page, ".topbar");
  expect(bar.height).toBeLessThan(80);
  for (const id of ["#scenario-title", "#objective", "#clock", "#sun-arc"])
    await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
  const board = await bounds(page, ".board");
  expect(board.y).toBeCloseTo(bar.y + bar.height, 0);
  expect(board.y + board.height).toBeGreaterThan(715);
  // The scene fills the whole width; it no longer keeps a 16:9 shape.
  expect(board.x).toBeCloseTo(0, 0);
  expect(board.width).toBeCloseTo(1280, 0);
  // The panels float over the map rather than beside it.
  const notes = await bounds(page, "#field-notes");
  expect(overlaps(notes, board)).toBe(true);
  for (const id of ["#field-notes", "#night", ".inventory", "#walk-controls"])
    await expect(page.locator(id)).toBeInViewport({ ratio: 1 });
  await expect(page.getByText(/^Camp readiness/)).toBeVisible();
  const stores = page.getByText(/^Pantry reserves/);
  await expect(stores).toBeHidden();
  await page.getByText("Stores and field guide").click();
  await selectTile(page, "H6");
  await expect(stores).toBeVisible();
});

test("the panels collapse and the picture recentres on the uncovered map", async ({ page }) => {
  await page.goto("/");
  const toggle = page.getByRole("button", { name: "Hide panels" });
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  // With the panels open, the camera's target sits in the middle of the map left of them.
  const board = await bounds(page, ".board");
  const aside = await bounds(page, "aside");
  const centre = await screenAt(page, 8, 0, 4);
  expect(Math.abs(centre.x - (board.x + aside.x) / 2)).toBeLessThan(board.width * 0.1);
  // Keyboard focus reaches a tile at the far east edge, even under the panels.
  await selectTile(page, "P7");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "P7");
  await toggle.click();
  await expect(page.locator("#field-notes")).toBeHidden();
  const show = page.getByRole("button", { name: "Show panels" });
  await expect(show).toHaveAttribute("aria-expanded", "false");
  await show.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Hide panels" })).toBeFocused();
  await expect(page.locator("#field-notes")).toBeVisible();
});

test("hiding the panels moves the picture's centre to the middle of the map", async ({ page }) => {
  await page.goto("/");
  const board = await bounds(page, ".board");
  const open = (await screenAt(page, 8, 0, 4)).x;
  await page.getByRole("button", { name: "Hide panels" }).click();
  await expect
    .poll(async () => (await screenAt(page, 8, 0, 4)).x)
    .toBeCloseTo(board.x + board.width / 2, -1);
  expect((await screenAt(page, 8, 0, 4)).x).toBeGreaterThan(open + 50);
  await page.getByRole("button", { name: "Show panels" }).click();
  await expect.poll(async () => (await screenAt(page, 8, 0, 4)).x).toBeCloseTo(open, -1);
});

test("status messages show briefly as a toast over the map", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("ArrowLeft");
  const toast = page.locator("#message");
  await expect(toast).toHaveText("Walked to the clearing");
  await expect(toast).toHaveCSS("opacity", "1");
  expect(overlaps(await bounds(page, "#message"), await bounds(page, ".board"))).toBe(true);
  await expect(toast).toHaveCSS("opacity", "0", { timeout: 8_000 });
  // The text stays in the live region after the toast fades.
  await expect(toast).toHaveText("Walked to the clearing");
});

test("narrow windows stack the panels below the map", async ({ page }) => {
  await page.setViewportSize({ width: 700, height: 900 });
  await page.goto("/");
  const board = await bounds(page, ".board");
  const panels = await bounds(page, "aside");
  expect(board.width).toBeGreaterThan(640);
  expect(panels.y).toBeGreaterThanOrEqual(board.y + board.height);
  await page.locator("#field-notes").scrollIntoViewIfNeeded();
  await expect(page.locator("#field-notes")).toBeInViewport();
});
