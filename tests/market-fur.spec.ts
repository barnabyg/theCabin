import { expect, test } from "@playwright/test";
import { action, walkTo } from "./controls";

test("a collected fur survives a save and sells once in town", async ({ page }) => {
  await page.goto("/");
  await walkTo(page, "N12");
  await action(page, /^Collect 1 fur/);
  await action(page, /^Save First winter/);
  await page.reload();
  await expect(page.getByRole("button", { name: /^Collect 1 fur/ })).toBeDisabled();
  await walkTo(page, "U11");
  await action(page, /^Walk to town/);
  await action(page, /^Sell 1 fur/);
  await expect(page.locator("#purse")).toHaveText("7 coins");
  await expect(page.getByRole("button", { name: /^Sell 1 fur/ })).toBeDisabled();
});
