import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { action, look, walkTo } from "./controls";

async function progress(page: Page) {
  return Number(await page.locator("#sun-arc").getAttribute("data-progress"));
}

/** Reopen First harvest from its own save with `daylight` minutes left before sunset. */
async function harvestWith(page: Page, daylight: number) {
  await page.evaluate((minutes) => {
    const key = "the-cabin.first-harvest";
    const save = JSON.parse(localStorage.getItem(key) ?? "{}");
    save.daylight = minutes;
    localStorage.setItem(key, JSON.stringify(save));
  }, daylight);
  await page.reload();
  await expect(page.locator("#clock")).toHaveText(
    `${Math.floor(daylight / 60)}h ${String(daylight % 60).padStart(2, "0")}m`,
  );
}

test("the clock tells the hour and the sun crosses to the date's sunset", async ({ page }) => {
  await page.goto("/");
  // Making camp falls on 1 November: sunrise 6:50 am, sunset 5:09 pm.
  await expect(page.locator("#clock-date")).toHaveText("1 November 1750");
  await expect(page.locator("#time-of-day")).toHaveText("6:50 am");
  await expect(page.locator("#clock")).toHaveText("10h 19m");
  await expect(page.locator("#sun-arc")).toHaveAttribute("data-progress", "0");
  await expect(page.locator("#daylight")).toHaveAttribute("data-phase", "day");
  expect((await look(page)).light).toMatchObject({ dusk: 0, moon: 0, stars: false });
  await expect(page.locator("#daylight-warning")).toBeHidden();
  // Each committed job moves the hour on by its minutes: a 5-minute walk and a 35-minute fell.
  await walkTo(page, "D4");
  await expect(page.locator("#time-of-day")).toHaveText("6:55 am");
  await action(page, /^Fell tree · 35 min/);
  await expect(page.locator("#time-of-day")).toHaveText("7:30 am");
  await expect(page.locator("#clock")).toHaveText("9h 39m");
  // Forty of the day's 619 minutes are spent.
  expect(await progress(page)).toBe(6);
  await action(page, /^Wait for nightfall/);
  await expect(page.locator("#time-of-day")).toHaveText("5:09 pm");
  await expect(page.locator("#clock-label")).toHaveText("NIGHT WATCH");
  await expect(page.locator("#sun-arc")).toHaveAttribute("data-progress", "100");
  await expect(page.locator("#daylight")).toHaveAttribute("data-phase", "dark");
  // The scene's sun sets and the moon and stars come out.
  await expect.poll(async () => (await look(page)).light).toMatchObject({ dusk: 1, stars: true });
  expect((await look(page)).light.moon).toBeGreaterThan(0);
  await expect(page.locator("#daylight-warning")).toBeHidden();
  // Each watch is three hours.
  await action(page, /^Keep watch/);
  await expect(page.locator("#time-of-day")).toHaveText("8:09 pm");
});

test("a spring day is longer than a winter day", async ({ page }) => {
  await page.goto("/?scenario=harvest&rules=quick");
  // 1 May: 13 h 38 min of daylight, from 5:11 am to 6:49 pm.
  await expect(page.locator("#clock-date")).toHaveText("1 May 1750");
  await expect(page.locator("#time-of-day")).toHaveText("5:11 am");
  await expect(page.locator("#clock")).toHaveText("13h 38m");
  // 1 December, day 92 of an older First winter save that began on 1 September, resumes as day
  // 52 of the calendar that begins on 11 October: 9 h 29 min, from 7:15 am to 4:44 pm.
  const winter = readFileSync("tests/fixtures/winter-day7-one-firewood.json", "utf8");
  const day = JSON.parse(winter);
  day.calendar = "90-day";
  day.market.homestead.spring.day = 92;
  day.market.homestead.daylight = 569;
  day.market.homestead.clock = "sunset";
  await page.evaluate(
    (v) => localStorage.setItem("the-cabin.first-winter", v),
    JSON.stringify(day),
  );
  await page.goto("/?scenario=winter");
  await expect(page.locator("#calendar")).toContainText("Winter · Day 52");
  await expect(page.locator("#clock-date")).toHaveText("1 December 1750");
  await expect(page.locator("#time-of-day")).toHaveText("7:15 am");
  await expect(page.locator("#clock")).toHaveText("9h 29m");
  await expect(page.locator("#sun-arc")).toHaveAttribute("data-progress", "0");
});

test("a save from fixed six-hour days resumes at the same share of the day", async ({ page }) => {
  await page.goto("/?scenario=harvest&rules=quick");
  await action(page, /^Save spring day/);
  // Older builds counted 360 minutes a day and wrote no clock mark. 90 minutes left is the
  // last quarter of the day, so 1 May's 818 minutes leave 205 before sunset.
  await page.evaluate(() => {
    const key = "the-cabin.first-harvest";
    const save = JSON.parse(localStorage.getItem(key) ?? "{}");
    save.daylight = 90;
    delete save.clock;
    localStorage.setItem(key, JSON.stringify(save));
  });
  await page.reload();
  await expect(page.locator("#clock")).toHaveText("3h 25m");
  await expect(page.locator("#time-of-day")).toHaveText("3:24 pm");
  await expect(page.locator("#sun-arc")).toHaveAttribute("data-progress", "75");
});

test("the light warms two hours before sunset, dims and warns in the last hour", async ({
  page,
}) => {
  await page.goto("/?scenario=harvest&rules=quick");
  await action(page, /^Save spring day/);
  const light = async () => (await look(page)).light;
  await harvestWith(page, 121);
  await expect(page.locator("#time-of-day")).toHaveText("4:48 pm");
  await expect(page.locator("#daylight")).toHaveAttribute("data-phase", "day");
  await expect.poll(light).toMatchObject({ glow: 0, dusk: 0 });
  // Two hours before sunset the evening begins and the light starts to warm.
  await harvestWith(page, 100);
  await expect(page.locator("#time-of-day")).toHaveText("5:09 pm");
  await expect(page.locator("#daylight")).toHaveAttribute("data-phase", "evening");
  await expect(page.locator("#daylight-warning")).toBeHidden();
  await expect.poll(async () => (await light()).glow).toBeGreaterThan(0);
  expect((await light()).dusk).toBe(0);
  // From an hour and a half before sunset the scene dims; under an hour, the clock warns.
  await harvestWith(page, 59);
  await expect(page.locator("#time-of-day")).toHaveText("5:50 pm");
  await expect(page.locator("#daylight")).toHaveAttribute("data-phase", "low");
  await expect(page.locator("#daylight-warning")).toBeVisible();
  await expect(page.locator("#daylight-warning")).toHaveText("Under an hour of daylight left");
  await expect.poll(async () => (await light()).dusk).toBeGreaterThan(0);
});
