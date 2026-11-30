import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { action, walkTo } from "./controls";

// Browser saves captured through player controls in a54285f (harvest) and c49fe2b (market).
const saved = JSON.parse(readFileSync("tests/fixtures/v1-browser-saves.json", "utf8"));
test.use({
  storageState: async ({ baseURL }, use) => {
    if (!baseURL) throw Error("Browser tests require a game URL");
    await use({ cookies: [], origins: [{ origin: baseURL, localStorage: saved }] });
  },
});

test("resume older harvest and market saves with their original goods", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Resume First harvest" }).click();
  await expect(page.locator("#calendar")).toContainText("Day 2");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "E5");
  await expect(page.locator("#load")).toHaveText("2 stone (2/2)");
  // A save from before First harvest went realistic keeps the quick recipe for new buildings.
  await action(page, /^Build menu/);
  const well = page.locator("#build-bar").getByRole("button", { name: "Well", exact: true });
  await expect(well).toContainText("Recipe · 4 stone");
  await expect(well).not.toContainText(" h");
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Resume Market day" }).click();
  await expect(page.locator("#town")).toContainText("Food portions purchased · 1");
  await expect(page.locator("#town")).toContainText("Furs purchased · 0");
  await expect(page.getByRole("button", { name: /^Take order/ })).toBeVisible();
  await expect(page.locator("#purse")).toHaveText("3 coins");
  await expect(page.locator("#load")).toHaveText("1 food (1/2)");
  // Its fixed four-hour day matches the new afternoon start, so its 157 minutes carry over.
  await expect(page.locator("#clock")).toHaveText("2h 37m");
  await expect(page.locator("#time-of-day")).toHaveText("4:38 pm");
  await action(page, /^Walk home/);
  await walkTo(page, "K4");
  await expect(page.locator("#inspect")).toContainText("Stone hearth ready");
  await expect(page.locator("#inspect")).toContainText("Outstanding · 0 logs, 0 stone");
});

/** The captured harvest save at E5, with a different pack and logs on the ground there. */
function harvestSave(load: Record<string, number>, groundLogs: number) {
  const entry = saved.find((e: { name: string }) => e.name === "the-cabin.first-harvest");
  const data = JSON.parse(entry.value);
  data.load = { ...data.load, stone: 0, ...load };
  data.plots[4 * 16 + 4].stock.logs = groundLogs;
  return [{ name: entry.name, value: JSON.stringify(data) }];
}

test.describe("a save from before logs were dragged", () => {
  test.use({
    storageState: async ({ baseURL }, use) => {
      if (!baseURL) throw Error("Browser tests require a game URL");
      const localStorage = harvestSave({ logs: 2 }, 0);
      await use({ cookies: [], origins: [{ origin: baseURL, localStorage }] });
    },
  });
  test("keeps both carried logs until they are set down", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Resume First harvest" }).click();
    await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "E5");
    await expect(page.locator("#load")).toHaveText("2 logs (2/1)");
    await expect(page.locator("#inspect")).toContainText("3 min per step");
    await action(page, /^Set down load/);
    await expect(page.locator("#load")).toHaveText("Empty (0/2)");
    await expect(page.locator("#inspect")).toContainText("On the ground · 2 logs");
    await action(page, /^Pick up logs/);
    await expect(page.locator("#load")).toHaveText("1 log (1/1)");
    await expect(page.locator("#inspect")).toContainText("On the ground · 1 log");
  });
});

test.describe("a pack already holding food", () => {
  test.use({
    storageState: async ({ baseURL }, use) => {
      if (!baseURL) throw Error("Browser tests require a game URL");
      const localStorage = harvestSave({ food: 1 }, 1);
      await use({ cookies: [], origins: [{ origin: baseURL, localStorage }] });
    },
  });
  test("has no room for a log", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Resume First harvest" }).click();
    await expect(page.locator("#load")).toHaveText("1 food (1/2)");
    await expect(page.getByRole("button", { name: /^Pick up logs/ })).toBeDisabled();
    await action(page, /^Set down load/);
    await action(page, /^Pick up logs/);
    await expect(page.locator("#load")).toHaveText("1 log (1/1)");
    await expect(page.getByRole("button", { name: /^Pick up food/ })).toBeDisabled();
  });
});

// Both saves were made via the original build controls on a89dbaff, before any stone was delivered.
for (const [stage, logs, nextStage] of [
  ["floor", 2, "Raise wall posts"],
  ["walls", 4, "Frame and shingle roof"],
] as const) {
  test.describe(`legacy ${stage} stage`, () => {
    const value = readFileSync(`tests/fixtures/v1-cabin-${stage}.json`, "utf8");
    test.use({
      storageState: async ({ baseURL }, use) => {
        if (!baseURL) throw Error("Browser tests require a game URL");
        await use({
          cookies: [],
          origins: [
            { origin: baseURL, localStorage: [{ name: "the-cabin.first-harvest", value }] },
          ],
        });
      },
    });
    test("keeps delivered timber, completes the cabin and reopens", async ({ page, context }) => {
      await page.goto("/");
      await page.getByRole("link", { name: "Resume First harvest" }).click();
      await expect(page.locator("#inspect")).toContainText(`Delivered · ${logs} logs, 0 stone`);
      await expect(page.locator("#cabin-heading")).toHaveText(nextStage);
      const next = page.locator("#cabin-next");
      for (let step = 0; step < 16 && (await next.isVisible()); step++) await next.click();
      await expect(page.locator("#inspect")).toContainText("Stone hearth ready");
      await action(page, /^Save spring day/);
      const reopened = await context.newPage();
      await page.close();
      await reopened.goto("/");
      await reopened.getByRole("link", { name: "Resume First harvest" }).click();
      await expect(reopened.locator("#inspect")).toContainText("Stone hearth ready");
      await expect(reopened.locator("#inspect")).toContainText("Delivered · 4 logs, 2 stone");
    });
  });
}

// A First winter save from the ten-day calendar, made on its fourth day (21 June) with a quick
// cabin, a pantry and a squash bed three of four watered days grown.
test.describe("a ten-day First winter save", () => {
  const value = readFileSync("tests/fixtures/winter-day4-cabin-pantry.json", "utf8");
  test.use({
    storageState: async ({ baseURL }, use) => {
      if (!baseURL) throw Error("Browser tests require a game URL");
      const localStorage = [{ name: "the-cabin.first-winter", value }];
      await use({ cookies: [], origins: [{ origin: baseURL, localStorage }] });
    },
  });
  test("maps onto the current calendar and keeps its quick cabin", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Resume First winter" }).click();
    // Old day 4 becomes 16 October, day 6 of the calendar that begins on 11 October, with the
    // whole day's daylight it had.
    await expect(page.locator("#calendar")).toHaveText(
      "Autumn · Day 6 · Winter begins 1 December, in 46 days",
    );
    await expect(page.locator("#clock-date")).toHaveText("16 October 1750");
    await expect(page.locator("#clock")).toHaveText("10h 56m");
    await expect(page.locator("#purse")).toHaveText("1 coin");
    await expect(page.locator("#inspect")).toContainText(
      "Squash · 75/100 growing days · Dry · Needs 1 water to grow",
    );
    await walkTo(page, "K4");
    await expect(page.locator("#inspect")).toContainText("Stone hearth ready");
    await expect(page.locator("#inspect")).toContainText("Delivered · 4 logs, 2 stone");
    await walkTo(page, "P6");
    await action(page, /^Walk to town/);
    await expect(page.locator("#town")).toContainText("24 food portions in stock");
    await expect(page.locator("#town")).toContainText("4 turnip seeds in stock");
    await action(page, /^Save First winter/);
    await page.reload();
    await expect(page.locator("#calendar")).toContainText("Day 6 ");
  });
});

// Version 1 First winter saves counted their days from 1 September 1750.
test.describe("a First winter save from the calendar that began on 1 September", () => {
  /** Rewrite a fresh campaign save as version 1 on old day `day`, then reload into it. */
  async function resumeOldDay(page: Page, day: number, daylight: number) {
    await page.goto("/?scenario=winter");
    await action(page, /^Save First winter/);
    await page.evaluate(
      ({ day, daylight }) => {
        const key = "the-cabin.first-winter";
        const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
        Object.assign(saved, { version: 1, calendar: "90-day" });
        const home = saved.market.homestead;
        home.spring.day = day;
        Object.assign(home, { daylight, clock: "sunset" });
        // A turnip bed half grown on the older 60-day crop time, at G6.
        home.plots[5 * 16 + 6].site = {
          kind: "Garden",
          crop: { variety: "turnip", days: 30, watered: false, moist: 3 },
        };
        localStorage.setItem(key, JSON.stringify(saved));
      },
      { day, daylight },
    );
    await page.reload();
    await expect(page.locator("#objective")).toContainText("thaw");
  }

  test("resumes on the same date, 40 days earlier in the count", async ({ page }) => {
    // Old day 76 is 15 November, the rain day, with 4 h 40 min of daylight left.
    await resumeOldDay(page, 76, 280);
    await expect(page.locator("#clock-date")).toHaveText("15 November 1750");
    await expect(page.locator("#calendar")).toHaveText(
      "Autumn · Day 36 · Winter begins 1 December, in 16 days · Rain tonight",
    );
    await expect(page.locator("#clock")).toHaveText("4h 40m");
    // The bed keeps its share of the growth it needs on the 45-day crop time.
    await walkTo(page, "G6");
    await expect(page.locator("#inspect")).toContainText("Turnip · 23/45 growing days");
    // The resumed campaign saves on the current calendar.
    await action(page, /^Save First winter/);
    const resaved = await page.evaluate(() => localStorage.getItem("the-cabin.first-winter"));
    expect(JSON.parse(resaved ?? "{}")).toMatchObject({
      version: 2,
      market: { homestead: { spring: { day: 36 } } },
    });
    await page.reload();
    await expect(page.locator("#clock-date")).toHaveText("15 November 1750");
    await expect(page.locator("#calendar")).toContainText("Autumn · Day 36 ");
  });

  test("a day before 11 October resumes on day 1 with its share of the day", async ({ page }) => {
    // Old day 2 is 2 September, 12 h 47 min long; 400 min left is the same share of 11 October.
    await resumeOldDay(page, 2, 400);
    await expect(page.locator("#clock-date")).toHaveText("11 October 1750");
    await expect(page.locator("#calendar")).toHaveText(
      "Autumn · Day 1 · Winter begins 1 December, in 51 days",
    );
    await expect(page.locator("#clock")).toHaveText("5h 48m");
  });
});
