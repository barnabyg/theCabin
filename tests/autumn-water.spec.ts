import { expect, test } from "@playwright/test";
import { action, plotAt, standAt, walkTo } from "./controls";
import { finishedCabin, finishedPantry, openWinter, rest } from "./winter-route";

test("leave a drinking pail's water at camp, sleep away, then return and recover", async ({
  page,
}) => {
  await openWinter(page, ({ market: { homestead } }) => {
    plotAt(homestead, "L11").stock.firewood = 4;
    plotAt(homestead, "L11").stock.food = 4;
    plotAt(homestead, "M11").site = { kind: "Well", complete: true, delivered: 4 };
  });
  await action(page, /^Pitch tent/);
  await action(page, /^Build campfire/);
  for (let piece = 0; piece < 4; piece++) await action(page, /^Add firewood/);
  await action(page, /^Light campfire/);
  await walkTo(page, "L12");
  await action(page, /^Fill drinking pail/);
  await expect(page.getByRole("button", { name: /^Fill watering can/ })).toBeDisabled();
  await expect(page.locator("#load")).toContainText("Drinking pail · 4 drinks");
  const night = page.locator("#night");
  await expect(night).toContainText("Drinking pail · 4/4 drinks");
  await walkTo(page, "L11");
  await action(page, /^Set down drinking pail/);
  await expect(page.locator("#inspect")).toContainText("Drinking pail · 4 drinks");
  await rest(page);
  await expect(page.locator("#inspect")).toContainText("Drinking pail · 3 drinks");
  await walkTo(page, "M11");
  await rest(page);
  await expect(night).toContainText("missed a drink");
  await expect(page.locator("#clock")).toHaveText("10h 03m");
  await action(page, /^Save First winter/);
  await page.reload();
  await expect(night).toContainText("missed a drink");
  await action(page, /^Fill drinking pail/);
  await walkTo(page, "L11");
  await expect(page.locator("#inspect")).toContainText("Drinking pail · 3 drinks");
  await action(page, /^Set down drinking pail/);
  await action(page, /^Pick up drinking pail/);
  await expect(night).toContainText("Drinking pail · 4/4 drinks");
  await rest(page);
  await expect(night).toContainText("woke rested");
  await expect(night).not.toContainText("missed a drink");
  await expect(page.locator("#inspect")).toContainText("Drinking pail · 2 drinks");
  await walkTo(page, "M11");
  await rest(page);
  await expect(night).toContainText("Drinking pail · 3/4 drinks");
  await action(page, /^Save First winter/);
  await page.reload();
  await expect(night).toContainText("Drinking pail · 3/4 drinks");
});

test("a warm autumn night without a drink alone costs an hour", async ({ page }) => {
  await openWinter(page, ({ market: { homestead } }) => {
    finishedCabin(homestead, 2, true);
    plotAt(homestead, "P9").stock.food = 2;
    standAt(homestead, "P9");
  });
  await rest(page);
  await expect(page.locator("#night")).toContainText("missed a drink");
  await expect(page.locator("#clock")).toHaveText("10h 05m");
  await walkTo(page, "L12");
  await action(page, /^Fill drinking pail/);
  await walkTo(page, "P9");
  await rest(page);
  await expect(page.locator("#clock")).toHaveText("11h 03m");
});

test("garden water can be carried and set down but cannot supply a drink", async ({ page }) => {
  await openWinter(page, ({ market }) => {
    finishedPantry(market.homestead);
  });
  await walkTo(page, "L12");
  await action(page, /^Fill watering can/);
  await walkTo(page, "K11");
  await expect(page.getByRole("button", { name: /^Store drinking water/ })).toBeDisabled();
  // The pantry takes only food and the drinking pail, so the can is set down beside it.
  await expect(page.getByRole("button", { name: /^Set down watering can/ })).toBeDisabled();
  await walkTo(page, "K10");
  await action(page, /^Set down watering can/);
  await action(page, /^Save First winter/);
  await page.reload();
  await action(page, /^Pick up watering can/);
  await expect(page.locator("#load")).toContainText("Watering can · 1 measure");
  await rest(page);
  await expect(page.locator("#night")).toContainText("missed a drink");
});

test("an older save keeps the carried log and leaves its separate pail at the settler's feet", async ({
  page,
}) => {
  await openWinter(page, (save) => {
    save.market.homestead.load.logs = 1;
    delete save.market.homestead.load.wateringCan;
    save.drinkingPail = 3;
  });
  await expect(page.locator("#load")).toHaveText("1 log (1/1)");
  await expect(page.getByRole("button", { name: /^Pick up drinking pail/ })).toBeDisabled();
  await action(page, /^Set down log/);
  await action(page, /^Pick up drinking pail/);
  await expect(page.locator("#load")).toContainText("Drinking pail · 3 drinks");
  await action(page, /^Save First winter/);
  await page.reload();
  await expect(page.locator("#load")).toContainText("Drinking pail · 3 drinks");
  await expect(page.getByRole("button", { name: /^Pick up drinking pail/ })).toHaveCount(0);
});
