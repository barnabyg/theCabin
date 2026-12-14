import { expect, test } from "@playwright/test";
import { action, plotAt, standAt, walkTo } from "./controls";
import {
  day,
  editSave,
  finishedCabin,
  finishedPantry,
  openWinter,
  rest,
  setDay,
  spendDaylight,
  winterToThaw,
} from "./winter-route";

test("trade a fur a day for 21 winter meals, then winter in the cabin to the thaw", async ({
  page,
}) => {
  await openWinter(page, ({ market }) => {
    finishedPantry(market.homestead);
    // Foraged food at the camp feeds the autumn nights, so the pantry keeps every bought meal.
    plotAt(market.homestead, "L11").stock.food = 13;
  });
  // Each day: check the trapline, sell the fur and carry home what the purse buys, at most a
  // full pack of two portions. Thirteen furs and the opening four coins buy 21 portions.
  const bought = [2, 2, 2, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1];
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
  await expect(page.locator("#town")).toContainText("3 food portions in stock");
  await action(page, /^Walk home/);

  // The cabin, water and firewood come from an edited save on the last autumn day.
  await editSave(page, ({ market }) => {
    const home = market.homestead;
    setDay(home, day.winter - 1);
    finishedCabin(home, 23, true);
    Object.assign(plotAt(home, "P9").stock, { food: 1, water: 1 });
    const pantry = plotAt(home, "K11").site;
    if (pantry) pantry.water = 21;
    standAt(home, "P9");
  });
  await expect(page.locator("#night")).toContainText("21 meals · 21 drinks");
  await winterToThaw(page, 21);
});
