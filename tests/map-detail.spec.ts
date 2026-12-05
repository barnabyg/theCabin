import { expect, type Page, test } from "@playwright/test";
import { action, cabinRecord, pausedClock, standAt, startFromSave, walkTo } from "./controls";

// Surface detail in the 3D view (#76): the ground map, grass tufts, the forest and the
// settler's poses, read through the scene's test hook rather than pixels.

interface Detail {
  level: "full" | "low";
  groundMap: string;
  tufts: number;
  hiddenTufts: number;
  worn: number;
  forest: number;
  broadleaves: number;
  pose: string;
}
const detail = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __cabin3d: { detail(): Detail } }).__cabin3d.detail(),
  );
const objects = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __cabin3d: { objects(): string[] } }).__cabin3d.objects(),
  );

test("the settler walks, swings the axe and carries logs", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await pausedClock(page);
  await page.goto("/");
  await page.clock.runFor(100);
  await expect(page.locator("canvas.scene-3d")).toBeVisible();
  // Software WebGL, as in headless browsers, gets the lighter level of detail.
  const start = await detail(page);
  expect(["low", "full"]).toContain(start.level);
  expect(start.pose).toBe("idle");
  expect(start.forest).toBe(520);
  expect(start.broadleaves).toBeGreaterThan(0);
  expect(start.tufts).toBeGreaterThan(200);

  await walkTo(page, "I9");
  await page.clock.runFor(160);
  expect((await detail(page)).pose).toBe("walk");
  await page.clock.runFor(3000);
  expect((await detail(page)).pose).toBe("idle");
  // The walk wears a path across the tiles it crossed.
  expect((await detail(page)).worn).toBeGreaterThan(2);

  await action(page, /^Fell tree/);
  await page.clock.runFor(160);
  expect((await detail(page)).pose).toBe("chop");
  await page.clock.runFor(1200);
  expect((await detail(page)).pose).toBe("idle");
  await action(page, /^Limb and buck 2 logs/);
  await action(page, /^Pick up logs/);
  await page.clock.runFor(1200);
  expect((await detail(page)).pose).toBe("drag");
  // The settler still wears the tool pack while dragging a log.
  expect((await objects(page)).filter((o) => o.startsWith("I9 "))).toEqual([
    "I9 settler",
    "I9 stump, 1 logs, mushrooms",
    "I9 worn tool pack",
  ]);
});

test.describe("a saved cabin", () => {
  test.beforeEach(async ({ page }) => {
    await startFromSave(
      page,
      (home) => {
        standAt(home, "P9");
        home.cabins = [cabinRecord(2, { delivered: { logs: 4, stone: 0 } })];
      },
      "/?rules=quick",
    );
  });
  test("clears grass, wears earth and grounds the cabin and its delivered log", async ({
    page,
  }) => {
    await page.goto("/?rules=quick");
    await expect
      .poll(() => objects(page))
      .toContain("P9 cabin south stage 2, cutaway, logs piled 1");
    const shown = await detail(page);
    // The cabin's six tiles and the trees and rocks keep their ground clear of tufts.
    expect(shown.hiddenTufts).toBeGreaterThan(30);
    expect(shown.groundMap).toBe("1600x896");
    const contact = await page.evaluate(() => {
      const { contactAt } = (
        window as unknown as { __cabin3d: { contactAt(x: number, z: number): number } }
      ).__cabin3d;
      // The unused log lies across the south sill. Sample on and beyond its exposed end.
      return {
        foundation: contactAt(11, 4),
        log: contactAt(11.84, 4.91),
        bare: contactAt(11.4, 4.91),
      };
    });
    expect(contact.foundation).toBeGreaterThan(150);
    expect(contact.log).toBeGreaterThan(contact.bare);
  });
});
