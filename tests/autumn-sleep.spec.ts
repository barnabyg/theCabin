import { expect, test } from "@playwright/test";
import { action, plotAt, walkTo } from "./controls";
import { openWinter, rest } from "./winter-route";

test("an exposed autumn night costs one hour and a heated tent restores a full day", async ({
  page,
}) => {
  await openWinter(page, ({ market: { homestead } }) => {
    Object.assign(plotAt(homestead, "G6").stock, { firewood: 2, food: 1, water: 1 });
  });
  await action(page, /^Pitch tent/);
  await action(page, /^Build campfire/);
  await action(page, /^Add firewood/);
  await action(page, /^Add firewood/);
  await action(page, /^Light campfire/);
  await walkTo(page, "H6");
  await rest(page);
  await expect(page.locator("#night")).toContainText("slept outside");
  await expect(page.locator("#clock")).toHaveText("10h 05m");
  await action(page, /^Save First winter/);
  await page.reload();
  await expect(page.locator("#night")).toContainText("slept outside");
  await expect(page.locator("#clock")).toHaveText("10h 05m");
  await walkTo(page, "G6");
  await expect(page.locator("#inspect")).toContainText("1 firewood · Lit");
  await rest(page);
  await expect(page.locator("#night")).toContainText("woke rested");
  await expect(page.locator("#clock")).toHaveText("11h 03m");
  await expect(page.locator("#inspect")).toContainText("0 firewood · Unlit");
  await rest(page);
  await expect(page.locator("#night")).toContainText("tent was cold");
});

test("pitching the tent at dusk resolves a cold night without pressing Rest", async ({ page }) => {
  await openWinter(page, ({ market: { homestead } }) => {
    homestead.daylight = 45;
  });
  let warning = "";
  page.once("dialog", async (dialog) => {
    warning = dialog.message();
    await dialog.accept();
  });
  await action(page, /^Pitch tent/);
  expect(warning).toContain("0 min before dusk");
  await expect(page.locator("#clock-date")).toHaveText("12 October 1750");
  await expect(page.locator("#night")).toContainText("tent was cold");
  await expect(page.locator("#clock")).toHaveText("10h 05m");
});
