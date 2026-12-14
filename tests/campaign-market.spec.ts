import { chromium, expect, test } from "@playwright/test";
import { action, walkTo } from "./controls";
import { finishedPantry, openWinter } from "./winter-route";

test("trade a fur for food, resume at the merchant, and fill the home pantry", async ({
  baseURL,
}, info) => {
  const launch = () => chromium.launchPersistentContext(info.outputPath("trader"), { baseURL });
  let browser = await launch();
  try {
    let page = browser.pages()[0];
    await openWinter(page, ({ market }) => finishedPantry(market.homestead));

    await walkTo(page, "N12");
    await action(page, /^Collect 1 fur/);
    await action(page, /^Find town road$/);
    await action(page, /^Walk here/);
    await action(page, /^Walk to town/);
    await expect(page.locator("#town")).toContainText("24 food portions in stock");
    await expect(page.locator("#town")).toContainText("Walk home with food · 60 min");
    await action(page, /^Buy 1 turnip seed/);
    await expect(page.getByRole("button", { name: /^Buy 1 food portion/ })).toBeDisabled();
    await expect(page.locator("#town")).toContainText("24 food portions in stock");
    await expect(page.locator("#purse")).toHaveText("1 coin");
    await expect(page.locator("#load")).toHaveText("1 fur (1/2)");

    await action(page, /^Sell 1 fur/);
    await expect(page.getByRole("button", { name: /^Sell 1 fur/ })).toBeDisabled();
    await action(page, /^Buy 1 food portion/);
    await expect(page.locator("#purse")).toHaveText("2 coins");
    await expect(page.locator("#load")).toHaveText("1 food (1/2)");
    await action(page, /^Save First winter/);
    await browser.close();
    browser = await launch();
    page = browser.pages()[0];
    await page.goto("/");
    await expect(page.locator("#purse")).toHaveText("2 coins");
    await expect(page.locator("#load")).toHaveText("1 food (1/2)");
    await expect(page.locator("#town")).toContainText("23 food portions in stock");
    await action(page, /^Buy 1 food portion/);
    await expect(page.locator("#purse")).toHaveText("0 coins");
    await expect(page.locator("#load")).toHaveText("2 food (2/2)");
    await expect(page.locator("#town")).toContainText("22 food portions in stock");
    await expect(page.getByRole("button", { name: /^Buy 1 food portion/ })).toBeDisabled();
    await action(page, /^Walk home · 60 min/);
    await walkTo(page, "K11");
    await action(page, /^Store harvest/);
    await expect(page.locator("#inspect")).toContainText("Stored · 2 portions");
    await expect(page.locator("#load")).toHaveText("Empty (0/2)");
    // The trapline was checked today, and the save kept that.
    await walkTo(page, "N12");
    await expect(page.getByRole("button", { name: /^Collect 1 fur/ })).toBeDisabled();
  } finally {
    await browser.close();
  }
});
