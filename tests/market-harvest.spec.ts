import { expect, test } from "@playwright/test";
import { action, rewriteHomestead, walkTo } from "./controls";

for (const portions of [1, 2])
  test(`withdraw and sell from a pantry of ${portions}`, async ({ page }) => {
    await page.goto("/?rules=quick");
    await rewriteHomestead(page, (home) => {
      home.plots[85].site = { kind: "Pantry", complete: true, delivered: 2, stored: portions };
    });
    await walkTo(page, "K11");
    await action(page, /^Withdraw 1 portion/);
    await walkTo(page, "U11");
    await action(page, /^Walk to town/);
    await action(page, /^Sell 1 food/);
    await expect(page.locator("#purse")).toHaveText("6 coins");
    await expect(page.locator("#town")).toContainText("Food portions purchased · 1");
  });
test("sowing needs enough daylight", async ({ page }) => {
  await page.goto("/");
  await rewriteHomestead(page, (home) => {
    home.daylight = 1;
    home.spring.seeds.turnip = 1;
    home.plots[86].site = { kind: "Garden" };
  });
  await expect(page.getByRole("button", { name: /^Sow turnip/ })).toBeDisabled();
});

test("town trading continues after the first day", async ({ page }) => {
  await page.goto("/");
  await action(page, /^Rest until tomorrow/);
  await walkTo(page, "U11");
  await action(page, /^Walk to town/);
  await action(page, /^Buy 1 turnip seed/);
  await expect(page.locator("#seeds")).toContainText("1 turnip");
});
