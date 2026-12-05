import { expect, test, type Page } from "@playwright/test";
import {
  action,
  cameraOf,
  clickTile,
  ghost,
  hoverTile,
  screenAt,
  screenOf,
  setCamera,
} from "./controls";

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

test("inspection holds the pointer through optical zoom and returns to the opening view", async ({
  page,
}) => {
  await page.goto("/?rules=quick");
  const home = await cameraOf(page);
  // Bare ground off centre, with the side panels still open.
  const before = await screenOf(page, "Q10");
  const span = await tileSpan(page, "Q10", "P10");
  await page.mouse.move(before.x, before.y);
  await page.mouse.wheel(0, -3000);
  await expect(page.getByRole("button", { name: "Zoom in" })).toBeDisabled();
  const after = await screenOf(page, "Q10");
  const magnification = (await tileSpan(page, "Q10", "P10")) / span;
  expect(magnification).toBeGreaterThan(15);
  // Browser wheel coordinates are integer CSS pixels. Check within one original pixel.
  expect(Math.abs(after.x - before.x) / magnification).toBeLessThan(1);
  expect(Math.abs(after.y - before.y) / magnification).toBeLessThan(1);
  await page.mouse.click(before.x, before.y);
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "Q10");
  await page.keyboard.press("Home");
  expect(await cameraOf(page)).toEqual(home);
  expect(await tileSpan(page, "Q10", "P10")).toBeCloseTo(span, 0);
});

for (const distance of [0.75, 55]) {
  test(`picking, pinned labels and placement survive resize at distance ${distance}`, async ({
    page,
  }) => {
    await page.goto("/?rules=quick");
    const label = page.locator('.map-label[data-text="TRAPLINE"]');
    for (const [width, pitch] of [
      [1440, 0.2],
      [1152, 1.5],
    ]) {
      await page.setViewportSize({ width, height: 820 });
      // Inspect the raised rail label separately. At maximum zoom the plot centre
      // and the label can be more than a viewport apart.
      const rail = { x: 8.25, y: 0.65, z: 6.9, yaw: 0.15, pitch, distance };
      await setCamera(page, { ...rail, x: rail.x + 0.13 });
      const at = await screenAt(page, rail.x, rail.y, rail.z);
      await expect
        .poll(async () => {
          const box = await label.boundingBox();
          return box
            ? Math.hypot(box.x + box.width / 2 - at.x, box.y + box.height / 2 - at.y)
            : Infinity;
        })
        .toBeLessThan(1);
      const ground = { x: 8.5, y: 0, z: 6.5, yaw: 0.15, pitch, distance };
      await setCamera(page, ground);
      await clickTile(page, "N12");
      await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "N12");
    }
    await action(page, /^Build menu/);
    await setCamera(page, { x: 11.5, z: 4.5, yaw: 0.4, pitch: 1.1, distance });
    await hoverTile(page, "Q10");
    await expect.poll(() => ghost(page)).toBe("P9 Cabin south allowed");
    await clickTile(page, "Q10");
    await expect(page.locator("#inspect")).toContainText("Blueprint");
  });
}

test("wheel inspection keeps a raised surface under the pointer at the lowest tilt", async ({
  page,
}) => {
  await page.goto("/?rules=quick");
  await setCamera(page, { x: 6.5, z: 5.5, pitch: 0.2, distance: 9 });
  const torso = await screenAt(page, 6.5, 0.55, 5.5);
  await page.mouse.move(torso.x, torso.y);
  await page.mouse.wheel(0, -3000);
  await expect(page.getByRole("button", { name: "Zoom in" })).toBeDisabled();
  await page.mouse.click(torso.x, torso.y);
  await page.mouse.move(torso.x + 1, torso.y);
  await expect(page.locator("#plan-tip")).toHaveAttribute("data-tile", "L11");
  await expect(page.locator("#plan-tip")).toContainText("Settler is here");
});
