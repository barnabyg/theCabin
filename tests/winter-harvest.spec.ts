import { readFileSync } from "node:fs";
import { chromium, expect, type Page, test } from "@playwright/test";
import { action, chooseBuilding, look, plotAt, selectTile, standAt, walkTo } from "./controls";
import {
  campaignKey,
  day,
  drawWater,
  finishedCabin,
  finishedPantry,
  openWinter,
  rest,
  restWeek,
  setDay,
  spendDaylight,
  winterToThaw,
} from "./winter-route";

// The harvest route through the first winter, cut at saved games so the parts run in
// parallel: sow autumn turnips, lift and store them, then winter in the cabin to the thaw.

const beds = ["G6", "H6", "I6"];

/** Open the default campaign with an older winter save. */
async function resume(page: Page, fixture: string) {
  const value = readFileSync(`tests/fixtures/${fixture}.json`, "utf8");
  await page.goto("/");
  await page.evaluate(([key, v]) => localStorage.setItem(key, v), [campaignKey, value]);
  await page.goto("/");
  await expect(page.locator("#scenario-title")).toHaveText("First winter");
}

test("trap two furs for three turnip seeds, tend the beds a week and reopen the garden", async ({
  baseURL,
}, info) => {
  const launch = () => chromium.launchPersistentContext(info.outputPath("winter"), { baseURL });
  let browser = await launch();
  try {
    let page = browser.pages()[0];
    await page.goto("/");
    await expect(page.locator("#objective")).toContainText("thaw");
    await expect(page.locator("#clock-date")).toHaveText("11 October 1750");
    await expect(page.locator("#calendar")).toHaveText(
      "Autumn · Day 1 · Winter begins 1 December, in 51 days",
    );
    await expect(page.locator("#night")).toContainText("Sow by 16 October");
    await walkTo(page, "I7");
    await spendDaylight(page, /^Collect 1 fur/, 15);
    // The trapline holds one fur a day.
    const trap = page.getByRole("button", { name: /^Collect 1 fur/ });
    await expect(trap).toBeDisabled();
    await expect(trap).toHaveAccessibleDescription("Trapline checked today");
    await rest(page);
    await action(page, /^Collect 1 fur/);
    await expect(page.locator("#load")).toContainText("2 fur");
    await walkTo(page, "P6");
    await spendDaylight(page, /^Walk to town/, 60);
    await expect(page.locator("#town")).toContainText("4 turnip seeds in stock");
    await expect(page.locator("#town")).toContainText("No squash seed in autumn");
    for (let fur = 0; fur < 2; fur++) await action(page, /^Sell 1 fur · 3 coins/);
    for (let seed = 0; seed < 3; seed++) await action(page, /^Buy 1 turnip seed · 3 coins/);
    await expect(page.locator("#purse")).toHaveText("1 coin");
    await expect(page.locator("#seeds")).toHaveText("3 turnip · 0 squash");
    await spendDaylight(page, /^Walk home/, 30);
    for (const [sown, bed] of beds.entries()) {
      await action(page, /^Build menu/);
      await chooseBuilding(page, "Garden");
      await selectTile(page, bed);
      await expect(page.locator("#inspect")).toContainText(
        `Turnip · ${3 - sown} seeds · 45 growing days · 1 water keeps it moist 7 days · 8 food`,
      );
      await spendDaylight(page, /^Sow turnip/, 4);
    }
    await expect(page.locator("#inspect")).toContainText(
      "Turnip · 0/45 growing days · Dry · Needs 1 water to grow",
    );
    await drawWater(page);
    for (const bed of beds) {
      if (bed === "I6") await drawWater(page, 1);
      await walkTo(page, bed);
      await spendDaylight(page, /^Water crop/, 2);
    }
    await expect(page.locator("#inspect")).toContainText(
      "Turnip · 0/45 growing days · Watered today · Moist 7 days",
    );
    // The settler has spent these first days trading and planting, with no camp built yet.
    for (let night = 0; night < 7; night++) await rest(page);
    await expect(page.locator("#calendar")).toContainText("Autumn · Day 9");
    await expect(page.locator("#inspect")).toContainText(
      "Turnip · 7/45 growing days · Dry · Needs 1 water to grow",
    );
    const before = await Promise.all(
      ["#clock", "#calendar", "#inspect"].map((id) => page.locator(id).textContent()),
    );
    await action(page, /^Save First winter/);
    await browser.close();
    browser = await launch();
    page = browser.pages()[0];
    await page.goto("/");
    for (const [i, id] of ["#clock", "#calendar", "#inspect"].entries())
      await expect(page.locator(id)).toHaveText(before[i] ?? "");
    await expect(page.locator("#purse")).toHaveText("1 coin");
  } finally {
    await browser.close();
  }
});

test("overnight rain waters every planted bed once, including beds watered by hand", async ({
  page,
}) => {
  await openWinter(page, ({ market }) => {
    const home = market.homestead;
    setDay(home, day.rain);
    for (const [i, bed] of beds.entries())
      plotAt(home, bed).site = {
        kind: "Garden",
        crop: { variety: "turnip", days: 10, watered: i === 2, moist: [0, 2, 7][i] },
      };
  });
  await rest(page);
  for (const bed of beds) {
    await selectTile(page, bed);
    await expect(page.locator("#inspect")).toContainText("Turnip · 11/45 growing days · Moist 6");
  }
});

test("lift three ripe turnip beds and store 24 winter meals", async ({ page }) => {
  await openWinter(page, ({ market }) => {
    const home = market.homestead;
    setDay(home, 46);
    plotAt(home, "G6").stock.food = 0;
    for (const bed of beds)
      plotAt(home, bed).site = {
        kind: "Garden",
        crop: { variety: "turnip", days: 44, watered: false, moist: 1 },
      };
    finishedPantry(home);
    finishedCabin(home, 1, true);
    Object.assign(plotAt(home, "K4").stock, { food: 1, water: 1 });
    standAt(home, "K4");
  });
  await selectTile(page, "G6");
  await expect(page.locator("#inspect")).toContainText("Turnip · 44/45 growing days · Moist 1");
  await restWeek(page);
  await expect(page.locator("#calendar")).toContainText("Autumn · Day 47");
  await expect(page.locator("#message")).toHaveText("The turnip bed at G6 is ready to harvest.");
  for (const bed of beds) {
    await walkTo(page, bed);
    await action(page, /^Harvest turnip/);
    await expect(page.locator("#inspect")).toContainText("8 food");
    for (let trip = 0; trip < 4; trip++) {
      await walkTo(page, bed);
      await action(page, /^Pick up food/);
      await walkTo(page, "F6");
      await action(page, /^Store harvest/);
    }
  }
  await expect(page.locator("#inspect")).toContainText("Stored · 24 portions · 24 winter meals");
  await expect(page.locator("#night")).toContainText("24 meals");
});

test("winter in the cabin through the cold spell to the thaw, then start afresh", async ({
  page,
}) => {
  await openWinter(page, ({ market }) => {
    const home = market.homestead;
    setDay(home, day.winter - 1);
    finishedCabin(home, 23, true);
    finishedPantry(home, "F6", 24, 21);
    Object.assign(plotAt(home, "K4").stock, { food: 1, water: 1 });
    standAt(home, "K4");
  });
  await expect(page.locator("#inspect")).toContainText("23 firewood · Lit");
  const winterSound = await page.locator("audio").getAttribute("src");
  await winterToThaw(page, 24);
  await expect(page.locator("#night")).not.toContainText("meals");
  const audio = page.locator("audio");
  await expect(audio).not.toHaveAttribute("src", winterSound ?? "");
  await selectTile(page, "K4");
  await expect(page.locator("#inspect")).toContainText("0 firewood · Unlit");
  await action(page, /^Start a fresh First winter/);
  await expect(page.locator("#calendar")).toContainText("Autumn · Day 1");
  await expect(page.locator("#clock-date")).toHaveText("11 October 1750");
  await expect(page.locator("#purse")).toHaveText("4 coins");
  await expect(page.locator("#clock")).toHaveText("11h 08m");
  await expect(page.locator("#load")).toHaveText("Empty (0/2)");
  await expect(page.locator("#seeds")).toHaveText("0 turnip · 0 squash");
  await expect(page.locator("#night")).toContainText("0 meals · 0 drinks");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "G6");
  await selectTile(page, "F6");
  await expect(page.locator("#inspect")).not.toContainText("Pantry");
  await selectTile(page, "K4");
  await expect(page.locator("#inspect")).not.toContainText("Hearth");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "First winter", exact: true })).toBeVisible();
});

test("an older ten-day save at the cold spell maps onto 19 December and reaches the thaw", async ({
  page,
}) => {
  await resume(page, "winter-cold-spell-lit");
  await expect(page.locator("#clock-date")).toHaveText("19 December 1750");
  await expect(page.locator("#calendar")).toContainText(
    `Winter · Day ${day.coldSpell} · Thaw after 21 December, 3 nights left · Cold spell tonight`,
  );
  // A quick cabin from the older rules stays quick.
  await expect(page.locator("#inspect")).toContainText("Delivered · 4 logs, 2 stone");
  await expect(page.locator("#night")).toContainText("unheated");
  await rest(page);
  await expect(page.locator("#inspect")).toContainText("3 firewood · Lit");
  await rest(page);
  await rest(page);
  await expect(page.getByRole("heading", { name: "Spring thaw" })).toBeVisible();
  await expect.poll(async () => (await look(page)).season).toBe("Thaw");
});

test("two unheated nights in the cabin force a retreat despite food and water", async ({
  page,
}) => {
  await resume(page, "winter-day7-one-firewood");
  // The older first winter night keeps its four nights before the thaw: 18 December.
  await expect(page.locator("#calendar")).toContainText(`Winter · Day ${day.coldSpell - 1}`);
  await expect(page.locator("#clock-date")).toHaveText("18 December 1750");
  await walkTo(page, "K4");
  await action(page, /^Light hearth/);
  await rest(page);
  await expect(page.locator("#inspect")).toContainText("0 firewood · Unlit");
  await rest(page);
  await expect(page.locator("#night")).toContainText("unheated");
  await rest(page);
  await expect(page.getByRole("heading", { name: "Retreat to town" })).toBeVisible();
  await expect(page.locator("#night")).toContainText("cold");
});
