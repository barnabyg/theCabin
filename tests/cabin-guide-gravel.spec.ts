import { expect, type Page, test } from "@playwright/test";
import { cabinRecord, objects, pausedClock, plotAt, standAt, startFromSave } from "./controls";

// A quick-rules cabin blueprint at K4, off the gravel bar, with its sill log delivered and the
// clearing's rock at E5 and F3 worked out, set up through an edited First harvest save. Its
// first stage still needs one stone, which only the gravel bar at L7–O7 can give.

/** Start First harvest with the blueprint at K4 and no raw rock left, through the save. */
async function setUp(page: Page) {
  await pausedClock(page);
  await startFromSave(page, "harvest", (home) => {
    standAt(home, "K4");
    home.cabins = [cabinRecord(0, { delivered: { logs: 1, stone: 0 } })];
    for (const rock of ["E5", "F3"]) delete plotAt(home, rock).rawStone;
  });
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
