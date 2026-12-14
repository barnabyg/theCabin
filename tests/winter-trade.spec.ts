import { expect, test } from "@playwright/test";
import { action, plotAt, walkTo } from "./controls";
import { finishedPantry, openWinter, rest, spendDaylight } from "./winter-route";

// Wintering on the stored meals is winter-harvest.spec.ts's thaw test; this covers the trade.
test("trade a fur a day for food and carry each day's meals home to the pantry", async ({
  page,
}) => {
  await openWinter(page, ({ market }) => {
    finishedPantry(market.homestead);
    // Foraged food at the camp feeds the autumn nights, so the pantry keeps every bought meal.
    plotAt(market.homestead, "L11").stock.food = 13;
  });
  // Each day: check the trapline, sell the fur and carry home what the purse buys, at most a
  // full pack of two portions. The opening four coins run out on day four, and from then on
  // the days alternate between one and two portions.
  const bought = [2, 2, 2, 2, 1];
  let meals = 0;
  for (const [trip, portions] of bought.entries()) {
    await walkTo(page, "N12");
    await spendDaylight(page, /^Collect 1 fur/, 15);
    await walkTo(page, "U11");
    await spendDaylight(page, /^Walk to town/, 60);
    await action(page, /^Sell 1 fur · 3 coins/);
    for (let food = 0; food < portions; food++) await action(page, /^Buy 1 food portion · 2 coins/);
    await spendDaylight(page, /^Walk home/, 60);
    await walkTo(page, "K11");
    await action(page, /^Store harvest/);
    meals += portions;
    await expect(page.locator("#night")).toContainText(`${meals} meal`);
    await expect(page.locator("#calendar")).toContainText(`Day ${trip + 1} `);
    await walkTo(page, "L11");
    await rest(page);
  }
  await expect(page.locator("#purse")).toHaveText("1 coin");
  await expect(page.locator("#seeds")).toHaveText("0 turnip · 0 squash");
  await walkTo(page, "U11");
  await action(page, /^Walk to town/);
  await expect(page.locator("#town")).toContainText("15 food portions in stock");
});
