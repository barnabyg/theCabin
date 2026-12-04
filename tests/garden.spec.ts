import { rewriteHomestead, plotAt } from "./controls";
import { chromium, expect, test } from "@playwright/test";
import { action, selectTile, walkTo, chooseBuilding } from "./controls";

test("carry stream water, resume a growing turnip bed and gather its yield once", async ({
  baseURL,
}, testInfo) => {
  const launch = () =>
    chromium.launchPersistentContext(testInfo.outputPath("settler"), { baseURL });
  let context = await launch();
  try {
    const page = context.pages()[0];
    await page.goto("/?rules=quick");
    await walkTo(page, "U11");
    await action(page, /^Walk to town/);
    await action(page, /^Buy 1 turnip seed/);
    await action(page, /^Walk home/);
    await walkTo(page, "L11");
    await action(page, /^Build menu/);
    await chooseBuilding(page, "Garden");
    await selectTile(page, "I9");
    await expect(page.getByRole("button", { name: "Prepare garden" })).toBeDisabled();
    await selectTile(page, "L11");
    await expect(page.locator("#inspect")).toContainText("Garden");
    await action(page, /^Sow turnip/);
    await expect(page.locator("#seeds")).toContainText("0 turnip");
    await walkTo(page, "L12");
    await action(page, /^Fill watering can at stream/);
    await selectTile(page, "L11");
    await expect(page.getByRole("button", { name: /^Walk here/ })).toHaveText("Walk here · 2 min");
    await walkTo(page, "L11");
    await action(page, /^Water crop/);
    await action(page, /^Rest until tomorrow/);
    await action(page, /^Save First winter/);
    await context.close();
    context = await launch();
    const resumed = context.pages()[0];
    await resumed.goto("/?rules=quick");
    await expect(resumed.locator("#calendar")).toContainText("Day 2");
    await expect(resumed.locator("#inspect")).toContainText("Turnip · 1/45 growing days");
    await rewriteHomestead(resumed, (home) => {
      const crop = plotAt(home, "L11").site?.crop as { days: number };
      crop.days = 44;
    });
    await action(resumed, /^Rest until tomorrow/);
    await action(resumed, /^Harvest turnip/);
    await expect(resumed.locator("#inspect")).toContainText("On the ground · 8 food");
    await expect(resumed.getByRole("button", { name: /^Harvest turnip/ })).toHaveCount(0);
  } finally {
    await context.close();
  }
});
