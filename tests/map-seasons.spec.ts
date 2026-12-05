import { expect, type Page, test } from "@playwright/test";
import { action, rewriteHomestead } from "./controls";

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
  light: {
    sky: string;
    sun: number;
    moon: number;
    stars: boolean;
    fill: number;
    shadowStrength: number;
    shadowRadius: number;
  };
}
const look = (page: Page) =>
  page.evaluate(() => (window as unknown as { __cabin3d: { look(): Look } }).__cabin3d.look());

/** Open the first winter campaign in 3D on a given day, through a saved game. */
async function openOnDay(page: Page, day: number) {
  await page.goto("/");
  await rewriteHomestead(page, (home) => {
    home.spring.day = day;
    // Five hours before sunset fits the shortest winter day.
    home.daylight = 300;
  });
  await expect(page.locator("canvas.scene-3d")).toBeVisible();
}

test("each campaign season and weather dresses the scene differently", async ({ page }) => {
  const days = [
    { day: 1, season: "Autumn", weather: "Clear" },
    { day: 36, season: "Autumn", weather: "Rain" },
    { day: 52, season: "Winter", weather: "Clear" },
    { day: 70, season: "Winter", weather: "Cold spell" },
    { day: 73, season: "Thaw", weather: "Clear" },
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

  const autumn = seen["Autumn Clear"],
    rain = seen["Autumn Rain"],
    winter = seen["Winter Clear"],
    cold = seen["Winter Cold spell"],
    thaw = seen["Thaw Clear"];
  // Turning leaves in autumn; bare branches from winter to the thaw.
  for (const leafy of [autumn, rain]) {
    expect(leafy.ground.snow).toBe(0);
    expect(leafy.ground.leaves).not.toBeNull();
  }
  expect(rain.rain).toBe(true);
  expect(rain.light.shadowStrength).toBeLessThan(autumn.light.shadowStrength);
  expect(rain.light.shadowRadius).toBeGreaterThan(autumn.light.shadowRadius);
  expect(rain.ground.wet).toBeGreaterThan(0.5);
  for (const dry of [autumn, winter, cold, thaw]) expect(dry.rain).toBe(false);
  expect(winter.ground).toMatchObject({ snow: 1, tufts: false, leaves: null });
  expect(cold.ground.cold).toBe(1);
  expect(cold.light.sky).not.toBe(winter.light.sky);
  expect(thaw.ground.snow).toBeGreaterThan(0);
  expect(thaw.ground.snow).toBeLessThan(1);
  expect(thaw.ground.tufts).toBe(true);
});

test("the clearing dries after the rain night", async ({ page }, info) => {
  await openOnDay(page, 36);
  await expect.poll(async () => (await look(page)).rain).toBe(true);
  const wet = (await look(page)).ground.wet;
  if (process.env.CABIN_TRACK_REVIEW)
    await page.locator("canvas.scene-3d").screenshot({ path: info.outputPath("rain.jpg") });
  await action(page, /^Rest until tomorrow/);
  await expect.poll(async () => (await look(page)).rain).toBe(false);
  expect((await look(page)).ground.wet).toBeLessThan(wet);
});

test("resting carries the 3D scene into the next season", async ({ page }) => {
  await openOnDay(page, 51);
  expect((await look(page)).season).toBe("Autumn");
  await action(page, /^Rest until tomorrow/);
  await expect(page.locator("#calendar")).toContainText("Winter");
  await expect.poll(async () => (await look(page)).season).toBe("Winter");
});

test("late dusk darkens the autumn scene", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("canvas.scene-3d")).toBeVisible();
  const day = await look(page);
  expect(day).toMatchObject({ season: "Autumn", weather: "Clear" });
  expect(day.light).toMatchObject({ moon: 0, stars: false });
  await rewriteHomestead(page, (home) => {
    home.daylight = 1;
  });
  await expect(page.locator("#daylight")).toHaveAttribute("data-phase", "low");
  await expect.poll(async () => (await look(page)).light.moon).toBeGreaterThan(0.3);
  const night = (await look(page)).light;
  expect(night.stars).toBe(true);
  expect(night.fill).toBeGreaterThan(0);
  expect(night.fill).toBeLessThan(day.light.fill);
  expect(night.shadowStrength).toBeLessThan(day.light.shadowStrength / 10);
  expect(night.sun).toBeLessThan(day.light.sun / 10);
  expect(night.sky).not.toBe(day.light.sky);
});
