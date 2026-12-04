import { expect, test } from "@playwright/test";
import { action, rewriteSave, fellTree, walkTo } from "./controls";

test("a penniless settler fulfils the firewood order and buys seed", async ({ page }) => {
  await page.goto("/");
  await rewriteSave(page, (save) => {
    save.market.coins = 0;
  });
  // The shortest route fells the tree at U12 beside the road and takes the order on delivery.
  await walkTo(page, "U12");
  await fellTree(page);
  await action(page, /^Split 1 log/);
  await action(page, /^Pick up firewood/);
  await walkTo(page, "U11");
  await action(page, /^Walk to town · 60 min/);
  await action(page, /^Take order · 2 firewood for 3 coins · no fee/);
  await expect(page.locator("#purse")).toHaveText("0 coins");
  await action(page, /^Deliver 2 firewood · receive 3 coins/);
  await expect(page.locator("#load")).toHaveText("Empty (0/2)");
  await expect(page.locator("#purse")).toHaveText("3 coins");
  await action(page, /^Save First winter/);
  await page.reload();
  await expect(page.locator("#town")).toContainText("Order paid");
  await expect(page.getByRole("button", { name: /^(Deliver 2 firewood|Take order)/ })).toHaveCount(
    0,
  );
  await expect(page.locator("#purse")).toHaveText("3 coins");
  await action(page, /^Buy 1 turnip seed/);
  await expect(page.locator("#purse")).toHaveText("0 coins");
  await expect(page.locator("#seeds")).toContainText("1 turnip");
});
