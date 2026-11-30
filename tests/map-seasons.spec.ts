import { expect, type Page, test } from "@playwright/test";
import { action } from "./controls";

// Seasons, weather and night in the 3D view (#77), read through the scene's test hook.

interface Look {
  season: string;
  weather: string;
  rain: boolean;
  ground: {
    snow: number;
    wet: number;
    cold: number;
    grass: string;
    specks: string | null;
    tufts: boolean;
    hills: string;
    leaves: string | null;
  };
  light: { sky: string; sun: number; moon: number; stars: boolean };
}
const look = (page: Page) =>
  page.evaluate(() => (window as unknown as { __cabin3d: { look(): Look } }).__cabin3d.look());

/** Open the first winter campaign in 3D on a given day, through a saved game. */
async function openOnDay(page: Page, day: number) {
  await page.goto("/?scenario=winter");
  await action(page, /^Save First winter/);
  await page.evaluate((d) => {
    const key = "the-cabin.first-winter";
    const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
    saved.market.homestead.spring.day = d;
    // Five hours before sunset fits the shortest winter day.
    saved.market.homestead.daylight = 300;
    localStorage.setItem(key, JSON.stringify(saved));
  }, day);
  await page.goto("/?scenario=winter");
  await expect(page.locator("canvas.scene-3d")).toBeVisible();
}

test("each campaign season and weather dresses the scene differently", async ({ page }) => {
  const days = [
    { day: 1, season: "Summer", weather: "Clear" },
    { day: 30, season: "Autumn", weather: "Clear" },
    { day: 76, season: "Autumn", weather: "Rain" },
    { day: 92, season: "Winter", weather: "Clear" },
    { day: 110, season: "Winter", weather: "Cold spell" },
    { day: 113, season: "Thaw", weather: "Clear" },
  ];
  const seen: Record<string, Look> = {};
  for (const { day, season, weather } of days) {
    await openOnDay(page, day);
    if (season !== "Thaw") await expect(page.locator("#calendar")).toContainText(season);
    const shown = await look(page);
    expect(shown).toMatchObject({ season, weather });
    seen[`${season} ${weather}`] = shown;
  }
  // No two days look alike.
  const dressed = Object.values(seen).map(({ ground, light, rain }) =>
    JSON.stringify({ ground, sky: light.sky, rain }),
  );
  expect(new Set(dressed).size).toBe(days.length);

  const summer = seen["Summer Clear"],
    autumn = seen["Autumn Clear"],
    rain = seen["Autumn Rain"],
    winter = seen["Winter Clear"],
    cold = seen["Winter Cold spell"],
    thaw = seen["Thaw Clear"];
  // Summer green, then turning leaves; bare branches from winter to the thaw.
  for (const leafy of [summer, autumn, rain]) {
    expect(leafy.ground.snow).toBe(0);
    expect(leafy.ground.leaves).not.toBeNull();
  }
  expect(summer.ground.leaves).not.toBe(autumn.ground.leaves);
  expect(rain.rain).toBe(true);
  expect(rain.ground.wet).toBeGreaterThan(0.5);
  for (const dry of [summer, autumn, winter, cold, thaw]) expect(dry.rain).toBe(false);
  expect(winter.ground).toMatchObject({ snow: 1, tufts: false, leaves: null });
  expect(cold.ground.cold).toBe(1);
  expect(cold.light.sky).not.toBe(winter.light.sky);
  expect(thaw.ground.snow).toBeGreaterThan(0);
  expect(thaw.ground.snow).toBeLessThan(1);
  expect(thaw.ground.tufts).toBe(true);
});

test("resting carries the 3D scene into the next season", async ({ page }) => {
  await openOnDay(page, 21);
  expect((await look(page)).season).toBe("Summer");
  await action(page, /^Rest until tomorrow/);
  await expect(page.locator("#calendar")).toContainText("Autumn");
  await expect.poll(async () => (await look(page)).season).toBe("Autumn");
});

test("night darkens the scene under the moon", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("canvas.scene-3d")).toBeVisible();
  const day = await look(page);
  expect(day).toMatchObject({ season: "None", weather: "Clear" });
  expect(day.light).toMatchObject({ moon: 0, stars: false });
  await action(page, /^Wait for nightfall/);
  await expect(page.locator("#daylight")).toHaveAttribute("data-phase", "dark");
  await expect.poll(async () => (await look(page)).light.moon).toBeGreaterThan(0.3);
  const night = (await look(page)).light;
  expect(night.stars).toBe(true);
  expect(night.sun).toBeLessThan(day.light.sun / 10);
  expect(night.sky).not.toBe(day.light.sky);
});
