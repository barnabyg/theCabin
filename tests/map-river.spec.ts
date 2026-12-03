import { rewriteHomestead } from "./controls";
import { expect, type Page, test } from "@playwright/test";

// The 3D river (#75). Assertions read the water's state through the scene's test hook,
// never pixels. Headless browsers use software WebGL, where the water only moves when
// something else redraws, so the tests switch its own frame loop on when they need it.

interface Water {
  time: number;
  frames: number;
  frozen: boolean;
  ice: number;
  grey: number;
  light: number;
  running: boolean;
}
type Look = { season: string; weather: string };
interface Shape {
  north: number;
  south: number;
  waterNorth: number;
  waterSouth: number;
  rocks: number;
  breaking: number;
  reeds: number;
}
type RiverHook = {
  state(): Water;
  shape(x: number): Shape;
  run(on: boolean): void;
  look(look: Look): void;
};

const water = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __cabin3d: { river: RiverHook } }).__cabin3d.river.state(),
  );
const run = (page: Page, on: boolean) =>
  page.evaluate(
    (o) => (window as unknown as { __cabin3d: { river: RiverHook } }).__cabin3d.river.run(o),
    on,
  );
const look = (page: Page, l: Look) =>
  page.evaluate(
    (v) => (window as unknown as { __cabin3d: { river: RiverHook } }).__cabin3d.river.look(v),
    l,
  );

const shapes = (page: Page, xs: number[]) =>
  page.evaluate(
    (list) =>
      list.map((x) =>
        (window as unknown as { __cabin3d: { river: RiverHook } }).__cabin3d.river.shape(x),
      ),
    xs,
  );

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("canvas.scene-3d")).toBeVisible();
});

test("the water moves on its own clock and stops asking for frames when switched off", async ({
  page,
}) => {
  await run(page, true);
  const start = await water(page);
  // With nothing else moving, the water keeps drawing frames and its clock runs.
  await expect
    .poll(async () => (await water(page)).time, { timeout: 15_000 })
    .toBeGreaterThan(start.time + 0.3);
  expect((await water(page)).frames).toBeGreaterThan(start.frames + 1);
  await run(page, false);
  await page.waitForTimeout(500);
  const stopped = (await water(page)).frames;
  await page.waitForTimeout(1000);
  expect((await water(page)).frames).toBe(stopped);
});

test("the river greys in autumn rain and the cold spell and freezes in winter", async ({
  page,
}) => {
  await look(page, { season: "Summer", weather: "Clear" });
  expect(await water(page)).toMatchObject({ frozen: false, ice: 0, grey: 0 });
  await look(page, { season: "Autumn", weather: "Clear" });
  expect((await water(page)).grey).toBeGreaterThan(0);
  expect((await water(page)).grey).toBeLessThan(1);
  await look(page, { season: "Autumn", weather: "Rain" });
  expect(await water(page)).toMatchObject({ frozen: false, ice: 0, grey: 1 });
  await look(page, { season: "Spring", weather: "Cold spell" });
  expect(await water(page)).toMatchObject({ frozen: false, grey: 1 });

  await look(page, { season: "Winter", weather: "Clear" });
  expect(await water(page)).toMatchObject({ frozen: true, ice: 1, running: false });
  // Frozen water doesn't move, even with its frame loop on.
  await run(page, true);
  const frozen = (await water(page)).time;
  await page.waitForTimeout(800);
  expect((await water(page)).time).toBe(frozen);

  await look(page, { season: "Summer", weather: "Clear" });
  expect(await water(page)).toMatchObject({ frozen: false, ice: 0, grey: 0, running: true });
  await run(page, false);
});

test("the water darkens with the evening light", async ({ page }) => {
  await expect.poll(async () => (await water(page)).frames).toBeGreaterThan(0);
  const day = (await water(page)).light;
  await rewriteHomestead(page, (home) => {
    home.daylight = 1;
  });
  await expect
    .poll(async () => (await water(page)).light, { timeout: 15_000 })
    .toBeLessThan(day * 0.7);
});

test("the banks wander beyond the clearing, while its south edge stays on the bank", async ({
  page,
}) => {
  // Along the clearing (x -3 to 19) the north bank is the clearing's edge, row 7.
  const clearing = await shapes(
    page,
    Array.from({ length: 23 }, (_, i) => i - 3),
  );
  for (const shape of clearing) expect(shape.north).toBeCloseTo(7, 6);
  // The river label (x 14, z 8.65) stands over the river.
  const [label] = await shapes(page, [14]);
  expect(label.north).toBeLessThan(8.65);
  expect(label.south).toBeGreaterThan(8.65);
  // Beyond it the banks wander and the river narrows and widens.
  const reach = await shapes(
    page,
    Array.from({ length: 67 }, (_, i) => i - 25),
  );
  const norths = reach.map((s) => s.north),
    widths = reach.map((s) => s.south - s.north);
  expect(Math.min(...norths)).toBeGreaterThanOrEqual(7);
  expect(Math.max(...norths) - Math.min(...norths)).toBeGreaterThan(0.8);
  expect(Math.max(...widths) - Math.min(...widths)).toBeGreaterThan(1);
  for (const s of reach) {
    expect(s.waterNorth).toBeGreaterThan(s.north);
    expect(s.waterSouth).toBeLessThan(s.south);
  }
  // Rocks on the shingle and in the stream, some breaking the surface, and reeds.
  expect(label.rocks).toBeGreaterThan(100);
  expect(label.breaking).toBeGreaterThan(4);
  expect(label.reeds).toBeGreaterThan(200);
});
