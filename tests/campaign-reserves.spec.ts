import { expect, test } from "@playwright/test";
import { action, fellTree, walkTo } from "./controls";
import { finishedPantry, finishedWoodpile, openWinter } from "./winter-route";

test("compare two pantry meals with a shorter and then a longer covered fuel reserve before winter", async ({
  page,
}) => {
  await openWinter(page, ({ market }) => {
    finishedPantry(market.homestead);
    finishedWoodpile(market.homestead);
  });
  await walkTo(page, "U11");
  await action(page, /^Walk to town/);
  await action(page, /^Buy 1 food portion/);
  await action(page, /^Buy 1 food portion/);
  await action(page, /^Walk home/);
  await walkTo(page, "K11");
  await action(page, /^Store harvest/);
  await expect(page.locator("#inspect")).toContainText("2 portions · 2 winter meals");
  const reserves = page.locator("#night");
  await expect(reserves).toContainText("2 meals");
  await walkTo(page, "G10");
  await fellTree(page);
  await action(page, /^Split 2 logs/);
  for (let trip = 0; trip < 2; trip++) {
    await walkTo(page, "G10");
    await action(page, /^Pick up firewood/);
    await walkTo(page, "M11");
    await action(page, /^Store firewood/);
    if (trip === 0) {
      await action(page, /^Withdraw 1 firewood/);
      await expect(reserves).toContainText("2 meals");
      await expect(reserves).toContainText("Covered woodpiles · 1 piece · 1 ordinary night");
      await action(page, /^Store firewood/);
    }
  }
  await expect(page.locator("#calendar")).toContainText("Autumn · Day 1");
  await expect(reserves).toContainText("2 meals");
  await expect(reserves).toContainText("Covered woodpiles · 4 pieces · 4 ordinary nights");
  await expect(page.locator("#inspect")).toContainText("4 pieces · 4 ordinary nights");
});
