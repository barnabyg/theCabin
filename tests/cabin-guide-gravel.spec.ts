import { expect, type Page, test } from "@playwright/test";
import { cabinRecord, objects, pausedClock, plotAt, standAt, startFromSave } from "./controls";

// A quick-rules cabin blueprint at P9, off the gravel bar, with its sill log delivered and the
// clearing's rock at J10 and K8 worked out, set up through an edited First winter save. Its
// first stage still needs one stone, which only the gravel bar at Q12–T12 can give.

/** Start First winter with the blueprint at P9 and no raw rock left, through the save. */
async function setUp(page: Page) {
  await pausedClock(page);
  await startFromSave(page, (home) => {
    standAt(home, "P9");
    home.cabins = [cabinRecord(0, { delivered: { logs: 1, stone: 0 } })];
    for (const rock of ["J10", "K8"]) delete plotAt(home, rock).rawStone;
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
  expect(scene).toEqual(expect.arrayContaining(["Q12 gravel 4", "T12 gravel 4"]));
  await expect(guide).toContainText("Bring 1 more stone to the cabin.");
  await expect(next).toHaveAccessibleName(/^Next step · Walk to the gravel bar · \d+ min$/);
  await next.click();
  // The nearest bar tile to the cabin is Q12, at the end of the bar.
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "Q12");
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
