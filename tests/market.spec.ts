import { expect, test } from "@playwright/test";
import { action, rewriteHomestead } from "./controls";

test("discard an unreadable campaign and start with four coins", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => localStorage.setItem("the-cabin.first-winter", "{"));
  await page.reload();
  await action(page, /^Discard save/);
  await expect(page.locator("#purse")).toHaveText("4 coins");
});

test("a retired bookmark resumes the current campaign", async ({ page }) => {
  await page.goto("/");
  await rewriteHomestead(page, (home) => {
    home.daylight = 120;
  });
  await page.goto("/?scenario=market");
  await expect(page.locator("#clock")).toHaveText("2h 00m");
});

test("resume at the merchant with purchases, stock and order intact", async ({ page }) => {
  await page.goto("/");
  await action(page, /^Find town road/);
  await action(page, /^Walk here/);
  await action(page, /^Walk to town/);
  await action(page, /^Take order/);
  await action(page, /^Buy 1 turnip seed/);
  await action(page, /^Buy 1 turnip seed/);
  await expect(page.getByRole("status")).toContainText("Need 3 coins");
  await action(page, /^Save First winter/);
  await page.reload();
  await expect(page.locator("#town")).toContainText("3 turnip seeds in stock");
  await expect(page.locator("#purse")).toHaveText("1 coin");
  await expect(page.getByRole("button", { name: /^Deliver 2 firewood/ })).toBeDisabled();
  await action(page, /^Walk home/);
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "U11");
});
