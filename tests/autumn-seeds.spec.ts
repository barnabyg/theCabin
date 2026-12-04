import { expect, test } from "@playwright/test";
import { action, walkTo } from "./controls";

test("the autumn merchant explains why squash is unavailable", async ({ page }) => {
  await page.goto("/");
  await walkTo(page, "U11");
  await action(page, /^Walk to town/);
  await expect(page.locator("#town")).toContainText("No squash seed in autumn");
  await expect(page.getByRole("button", { name: /Buy .*squash/ })).toHaveCount(0);
});

test("the autumn merchant has a finite turnip seed supply", async ({ page }) => {
  await page.goto("/");
  await walkTo(page, "U11");
  await action(page, /^Walk to town/);
  await expect(page.locator("#town")).toContainText("4 turnip seeds in stock");
  await action(page, /^Buy 1 turnip seed/);
  await expect(page.locator("#town")).toContainText("3 turnip seeds in stock");
});
