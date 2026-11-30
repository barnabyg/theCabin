import { expect, type Page, test } from "@playwright/test";
import { objects, pausedClock } from "./controls";

// A quick-rules cabin blueprint at K4, off the gravel bar, with its sill log delivered and the
// clearing's rock at E5 and F3 worked out, set up through an edited First harvest save. Its
// first stage still needs one stone, which only the gravel bar at L7–O7 can give.
const k4 = { x: 10, y: 3 };
const COLS = 16;
const index = (x: number, y: number) => y * COLS + x;
const cabinRecord = {
  origin: k4,
  facing: "south",
  delivered: { logs: 1, stone: 0 },
  stage: 0,
  hearth: { fuel: 0, lit: false },
};
type Save = Record<string, unknown>;

/** Start First harvest, save it, rewrite the save and reload into it. */
async function setUp(page: Page) {
  const key = "the-cabin.first-harvest";
  await pausedClock(page);
  await page.goto("/?scenario=harvest");
  await page.getByRole("button", { name: /^Save spring day/ }).click();
  const saved: Save = JSON.parse(
    (await page.evaluate((k) => localStorage.getItem(k), key)) ?? "{}",
  );
  Object.assign(saved, { position: k4, selected: k4, cabins: [cabinRecord] });
  const plots = saved.plots as { rawStone?: number }[];
  for (const [x, y] of [
    [4, 4], // E5
    [5, 2], // F3
  ])
    delete plots[index(x, y)].rawStone;
  await page.evaluate(([k, value]) => localStorage.setItem(k, value), [key, JSON.stringify(saved)]);
  await page.reload();
}

test("the cabin guide sends the settler to the gravel bar once the rock is worked out", async ({
  page,
}) => {
  await setUp(page);
  const next = page.locator("#cabin-next");
  const guide = page.locator("#cabin-guide");
  const inspect = page.locator("#inspect");
  await expect(guide).toBeVisible();
  // No raw rock is left in the clearing, and the bar is untouched beside the cabin.
  const scene: string[] = await objects(page);
  expect(scene.filter((entry) => / rock \d/.test(entry))).toEqual([]);
  expect(scene).toEqual(expect.arrayContaining(["L7 gravel 4", "O7 gravel 4"]));
  await expect(guide).toContainText("Bring 1 more stone to the cabin.");
  await expect(next).toHaveAccessibleName(/^Next step · Walk to the gravel bar · \d+ min$/);
  await next.click();
  // The nearest bar tile to the cabin is L7, at the end of the bar.
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "L7");
  await expect(inspect).toContainText("Gravel bar · 4 loose stone to gather");
  await expect(next).toHaveAccessibleName(/^Next step · Gather river stone · 1 of 4/);
  await next.click();
  await expect(inspect).toContainText("Gravel bar · 3 loose stone");
  await expect(inspect).toContainText("On the ground · 1 stone");
  await expect(next).toHaveAccessibleName(/^Next step · Pick up stone/);
  await next.click();
  await expect(page.locator("#load")).toContainText("1 stone");
  await expect(next).toHaveAccessibleName(/^Next step · Walk to the cabin · \d+ min$/);
  await next.click();
  await expect(next).toHaveAccessibleName(/^Next step · Deliver materials/);
  await next.click();
  // With its stone delivered, the first stage can begin.
  await expect(next).toHaveAccessibleName(/^Next step · Set footings and sills/);
  await next.click();
  await expect(inspect).toContainText("Sills set");
});
