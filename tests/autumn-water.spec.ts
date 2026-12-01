import { expect, test } from "@playwright/test";
import { action, plotAt, standAt, walkTo } from "./controls";
import { finishedCabin, openWinter, rest } from "./winter-route";

test("leave a drinking pail's water at camp, sleep away, then return and recover", async ({
  page,
}) => {
  await openWinter(page, ({ market: { homestead } }) => {
    plotAt(homestead, "G6").stock.firewood = 4;
    plotAt(homestead, "G6").stock.food = 4;
    plotAt(homestead, "H6").site = { kind: "Well", complete: true, delivered: 4 };
  });
  await action(page, /^Pitch tent/);
  await action(page, /^Build campfire/);
  for (let piece = 0; piece < 4; piece++) await action(page, /^Add firewood/);
  await action(page, /^Light campfire/);
  await walkTo(page, "G7");
  await action(page, /^Fill drinking pail/);
  const night = page.locator("#night");
  await expect(night).toContainText("Drinking pail · 4/4 drinks");
  await walkTo(page, "G6");
  await action(page, /^Leave drinking water/);
  await expect(page.locator("#inspect")).toContainText("4 water");
  await rest(page);
  await expect(page.locator("#inspect")).toContainText("3 water");
  await walkTo(page, "H6");
  await rest(page);
  await expect(night).toContainText("missed a drink");
  await expect(page.locator("#clock")).toHaveText("10h 03m");
  await action(page, /^Save First winter/);
  await page.reload();
  await expect(night).toContainText("missed a drink");
  await action(page, /^Fill drinking pail/);
  await walkTo(page, "G6");
  await expect(page.locator("#inspect")).toContainText("3 water");
  await action(page, /^Leave drinking water/);
  await action(page, /^Take camp water/);
  await expect(night).toContainText("Drinking pail · 4/4 drinks");
  await rest(page);
  await expect(night).toContainText("woke rested");
  await expect(night).not.toContainText("missed a drink");
  await expect(page.locator("#inspect")).toContainText("2 water");
  await walkTo(page, "H6");
  await rest(page);
  await expect(night).toContainText("Drinking pail · 3/4 drinks");
  await action(page, /^Save First winter/);
  await page.reload();
  await expect(night).toContainText("Drinking pail · 3/4 drinks");
});

test("a warm autumn night without a drink alone costs an hour", async ({ page }) => {
  await openWinter(page, ({ market: { homestead } }) => {
    finishedCabin(homestead, 2, true);
    plotAt(homestead, "K4").stock.food = 2;
    standAt(homestead, "K4");
  });
  await rest(page);
  await expect(page.locator("#night")).toContainText("missed a drink");
  await expect(page.locator("#clock")).toHaveText("10h 05m");
  await walkTo(page, "G7");
  await action(page, /^Fill drinking pail/);
  await walkTo(page, "K4");
  await rest(page);
  await expect(page.locator("#clock")).toHaveText("11h 03m");
});
