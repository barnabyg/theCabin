import { expect, test } from "@playwright/test";
import { action, walkTo } from "./controls";
import { finishedPantry, openWinter } from "./winter-route";

test("withdraw a ration and collect a fur at a trapline pantry", async ({ page }) => {
  await openWinter(page, ({ market }) => finishedPantry(market.homestead, "N12"));
  await walkTo(page, "U11");
  await action(page, /^Walk to town/);
  await action(page, /^Buy 1 food portion/);
  await action(page, /^Walk home/);
  await walkTo(page, "N12");
  await action(page, /^Store harvest/);
  await expect(page.getByRole("button", { name: /^Withdraw 1 portion/ })).toBeEnabled();
  await action(page, /^Withdraw 1 portion/);
  await expect(page.getByRole("button", { name: /^Collect 1 fur/ })).toBeDisabled();
  await action(page, /^Set down food/);
  const marker = page.locator('.map-label[data-text="TRAPLINE"]');
  await expect(marker).toHaveClass(/fur-ready/);
  await action(page, /^Collect 1 fur/);
  await expect(marker).not.toHaveClass(/fur-ready/);
  await expect(page.locator("#inspect")).toContainText("Stored · 0 portions");
  await expect(page.locator("#load")).toHaveText("1 fur (1/2)");
});
