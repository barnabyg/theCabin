import { finishedCabin, openWinter, setDay } from "./winter-route";
import { expect, type Page, test } from "@playwright/test";
import { action, plotAt, readSave, rewriteSave, walkTo } from "./controls";

test.describe("a saved First winter homestead", () => {
  test("keeps the date, garden, merchant and cabin", async ({ page }) => {
    await openWinter(page, (save) => {
      const home = save.market.homestead;
      setDay(home, 6, 656);
      finishedCabin(home);
      save.market.coins = 1;
      plotAt(home, "L11").site = {
        kind: "Garden",
        crop: { variety: "turnip", days: 5, watered: false, moist: 0 },
      };
    });

    await expect(page.locator("#calendar")).toHaveText(
      "Autumn · Day 6 · Winter begins 1 December, in 46 days",
    );
    await expect(page.locator("#clock-date")).toHaveText("16 October 1750");
    await expect(page.locator("#clock")).toHaveText("10h 56m");
    await expect(page.locator("#purse")).toHaveText("1 coin");
    await expect(page.locator("#inspect")).toContainText(
      "Turnip · 5/45 growing days · Dry · Needs 1 water to grow",
    );
    await walkTo(page, "P9");
    await expect(page.locator("#inspect")).toContainText("Stone hearth ready");
    await expect(page.locator("#inspect")).toContainText("Delivered · 40 logs, 20 stone");
    await walkTo(page, "U11");
    await action(page, /^Walk to town/);
    await expect(page.locator("#town")).toContainText("24 food portions in stock");
    await expect(page.locator("#town")).toContainText("4 turnip seeds in stock");
    await action(page, /^Save First winter/);
    await page.reload();
    await expect(page.locator("#calendar")).toContainText("Day 6 ");
  });
});

test.describe("campaign dates and crop progress", () => {
  async function resumeDay(page: Page, day: number, daylight: number) {
    await page.goto("/");
    await rewriteSave(page, (saved) => {
      const home = saved.market.homestead;
      home.spring.day = day;
      Object.assign(home, { daylight, clock: "sunset" });
      plotAt(home, "L11").site = {
        kind: "Garden",
        crop: { variety: "turnip", days: 23, watered: false, moist: 3 },
      };
    });
    await expect(page.locator("#objective")).toContainText("thaw");
  }

  test("resumes on the rain day with crop progress intact", async ({ page }) => {
    await resumeDay(page, 36, 280);
    await expect(page.locator("#clock-date")).toHaveText("15 November 1750");
    await expect(page.locator("#calendar")).toHaveText(
      "Autumn · Day 36 · Winter begins 1 December, in 16 days · Rain tonight",
    );
    await expect(page.locator("#clock")).toHaveText("4h 40m");
    await walkTo(page, "L11");
    await expect(page.locator("#inspect")).toContainText("Turnip · 23/45 growing days");
    // The resumed campaign saves on the current calendar.
    await action(page, /^Save First winter/);
    expect(await readSave(page)).toMatchObject({
      version: 2,
      market: { homestead: { spring: { day: 36 } } },
    });
    await page.reload();
    await expect(page.locator("#clock-date")).toHaveText("15 November 1750");
    await expect(page.locator("#calendar")).toContainText("Autumn · Day 36 ");
  });

  test("resumes partway through the first day", async ({ page }) => {
    await resumeDay(page, 1, 348);
    await expect(page.locator("#clock-date")).toHaveText("11 October 1750");
    await expect(page.locator("#calendar")).toHaveText(
      "Autumn · Day 1 · Winter begins 1 December, in 51 days",
    );
    await expect(page.locator("#clock")).toHaveText("5h 48m");
  });
});
