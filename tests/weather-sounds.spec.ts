import { expect, test } from "@playwright/test";
import { action, pausedClock, soundLayers, soundState, standAt, walkTo } from "./controls";
import { day, finishedCabin, openWinter, setDay } from "./winter-route";

// Weather and shelter in the wilderness soundscape, read through the named-sound hook. The
// paused clock holds every crossfade, so each test reads the state the homestead settles into.

test("rain patters on the tent canvas, with distant thunder", async ({ page }) => {
  await pausedClock(page);
  await openWinter(page, ({ market }) => setDay(market.homestead, day.rain));
  await expect(page.locator("#calendar")).toContainText("Rain tonight");
  await action(page, /^Pitch tent/);
  await expect.poll(() => soundLayers(page)).toContain("rain-canvas");
  const layers = await soundLayers(page);
  expect(layers).toContain("thunder");
  expect(layers).not.toContain("rain-roof");
});

test("rain drums on the cabin roof, and the cabin muffles the outdoors until the settler leaves", async ({
  page,
}) => {
  await pausedClock(page);
  await openWinter(page, ({ market }) => {
    setDay(market.homestead, day.rain);
    finishedCabin(market.homestead);
    standAt(market.homestead, "P9");
  });
  await page.locator("#calendar").click();
  await expect.poll(() => soundLayers(page)).toContain("rain-roof");
  expect(await soundLayers(page)).toEqual(expect.arrayContaining(["thunder"]));
  expect(await soundLayers(page)).not.toContain("rain-canvas");
  expect(await soundState(page)).toMatchObject({ muffled: true });

  await walkTo(page, "L11");
  await expect.poll(async () => (await soundState(page)).muffled).toBe(false);
  expect(await soundLayers(page)).toContain("rain");
});

test("snow on the ground hushes the wilderness", async ({ page }) => {
  await pausedClock(page);
  await openWinter(page);
  await page.locator("#calendar").click();
  await expect.poll(() => soundLayers(page)).toContain("river");
  expect(await soundState(page)).toMatchObject({ hushed: false });

  await openWinter(page, ({ market }) => setDay(market.homestead, day.winter));
  await page.locator("#calendar").click();
  await expect.poll(async () => (await soundState(page)).hushed).toBe(true);
});

test("a cold spell howls and cracks freezing trees", async ({ page }) => {
  await pausedClock(page);
  await openWinter(page, ({ market }) => setDay(market.homestead, day.coldSpell));
  await expect(page.locator("#calendar")).toContainText("Cold spell tonight");
  await page.locator("#calendar").click();
  await expect.poll(() => soundLayers(page)).toContain("wind-howl");
  expect(await soundLayers(page)).toContain("frost-cracks");
  expect(await soundLayers(page)).not.toContain("thunder");
});
