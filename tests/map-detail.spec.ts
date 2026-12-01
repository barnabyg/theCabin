import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { action, fellTree } from "./controls";

// Surface detail in the 3D view (#76): the ground map, grass tufts, the forest and the
// settler's poses, read through the scene's test hook rather than pixels.

interface Detail {
  level: "full" | "low";
  groundMap: string;
  tufts: number;
  hiddenTufts: number;
  clutter: number;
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

/** Record every pose the settler takes from now on. */
async function watchPoses(page: Page) {
  await page.evaluate(() => {
    const seen = new Set<string>();
    const hook = (window as unknown as { __cabin3d: { detail(): Detail } }).__cabin3d;
    const sample = () => {
      seen.add(hook.detail().pose);
      requestAnimationFrame(sample);
    };
    sample();
    Object.assign(window, { __poses: seen });
  });
  return () => page.evaluate(() => [...(window as unknown as { __poses: Set<string> }).__poses]);
}

async function walkTo(page: Page, code: string) {
  await page.getByRole("button", { name: code, exact: true }).focus();
  await page.keyboard.press("Enter");
  await action(page, /^Walk here/);
}

test("the settler walks, swings the axe and carries logs", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("canvas.scene-3d")).toBeVisible();
  // Software WebGL, as in headless browsers, gets the lighter level of detail.
  const start = await detail(page);
  expect(["low", "full"]).toContain(start.level);
  expect(start.pose).toBe("idle");
  expect(start.forest).toBe(520);
  expect(start.broadleaves).toBeGreaterThan(0);
  expect(start.tufts).toBeGreaterThan(200);
  const poses = await watchPoses(page);

  await walkTo(page, "D4");
  await expect.poll(poses).toContain("walk");
  await expect.poll(async () => (await detail(page)).pose).toBe("idle");
  // The walk wears a path across the tiles it crossed.
  expect((await detail(page)).worn).toBeGreaterThan(2);

  await fellTree(page);
  await expect.poll(poses).toContain("chop");
  await expect.poll(async () => (await detail(page)).pose).toBe("idle");
  await action(page, /^Pick up logs/);
  await expect.poll(async () => (await detail(page)).pose).toBe("drag");
  // The settler still wears the tool pack while dragging a log.
  expect((await objects(page)).filter((o) => o.startsWith("D4 "))).toEqual([
    "D4 settler",
    "D4 stump, 1 logs",
    "D4 worn tool pack",
  ]);
});

test.describe("a saved cabin", () => {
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
  test("clears grass and wears the earth around the cabin", async ({ page }) => {
    await page.goto("/?scenario=harvest&rules=quick");
    await expect
      .poll(() => objects(page))
      .toContain("K4 cabin south stage 2, cutaway, logs piled 1");
    const shown = await detail(page);
    // The cabin's six tiles and the trees and rocks keep their ground clear of tufts.
    expect(shown.hiddenTufts).toBeGreaterThan(30);
    expect(shown.groundMap).toBe("1000x560");
  });
});
