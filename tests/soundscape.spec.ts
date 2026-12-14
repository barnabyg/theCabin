import { expect, test } from "@playwright/test";
import { type SoundscapeInput, soundscape } from "../src/soundscape";
import { action, pausedClock, plotAt, soundLayers, soundState, standAt } from "./controls";
import { day, finishedCabin, openWinter, rest, setDay } from "./winter-route";

// The wilderness bed of wind, river and fire, read through the named-sound hook. Layer
// changes and crossfades run on the page clock, so the paused clock controls them.

test("wind and the river play after the first interaction, and mute silences them", async ({
  page,
}) => {
  await pausedClock(page);
  await page.goto("/");
  await expect(page.locator("#objective")).toContainText("thaw");
  expect(await soundLayers(page)).toEqual([]);
  await page.locator("#calendar").click();
  await expect.poll(async () => (await soundLayers(page)).sort()).toEqual(["river", "wind-leaves"]);

  await page.getByRole("button", { name: "Game sounds" }).click();
  expect(await soundState(page)).toMatchObject({ muted: true });
  expect((await soundLayers(page)).sort()).toEqual(["river", "wind-leaves"]);
});

test("the wind crossfades from leaves to bare branches as winter comes", async ({ page }) => {
  await pausedClock(page);
  await openWinter(page, ({ market }) => {
    setDay(market.homestead, day.winter - 1);
    finishedCabin(market.homestead, 6, true);
    standAt(market.homestead, "P9");
  });
  await page.locator("#calendar").click();
  await expect.poll(() => soundLayers(page)).toContain("wind-leaves");
  expect(await soundLayers(page)).toContain("fire-hearth");
  await rest(page);
  await expect(page.locator("#calendar")).toContainText("Winter");
  // Both winds play while they crossfade, until the page clock runs the fade out.
  expect(await soundLayers(page)).toEqual(expect.arrayContaining(["wind-leaves", "wind-bare"]));
  await page.clock.runFor(3500);
  const layers = await soundLayers(page);
  expect(layers).toContain("wind-bare");
  expect(layers).not.toContain("wind-leaves");
});

test("summer wind rustles leaves and winter wind sounds through bare branches", () => {
  const quiet: Omit<SoundscapeInput, "season"> = {
    weather: "Clear",
    phase: "day",
    inside: false,
    settler: { x: 0, z: 0 },
    fires: [],
  };
  expect(Object.keys(soundscape({ ...quiet, season: "Summer" }).layers)).toContain("wind-leaves");
  expect(Object.keys(soundscape({ ...quiet, season: "Winter" }).layers)).toContain("wind-bare");
});

test("a lit campfire crackles until it burns out", async ({ page }) => {
  await pausedClock(page);
  await openWinter(page, ({ market: { homestead } }) => {
    Object.assign(plotAt(homestead, "L11").stock, { firewood: 1, food: 1, water: 1 });
  });
  await action(page, /^Pitch tent/);
  await action(page, /^Build campfire/);
  await action(page, /^Add firewood/);
  await expect.poll(() => soundLayers(page)).toContain("wind-leaves");
  expect(await soundLayers(page)).not.toContain("fire-camp");
  await action(page, /^Light campfire/);
  expect(await soundLayers(page)).toContain("fire-camp");

  // The one piece burns through the night, and the cold campfire fades out.
  await rest(page);
  await expect(page.locator("#inspect")).toContainText("0 firewood · Unlit");
  expect(await soundLayers(page)).toContain("fire-camp");
  await page.clock.runFor(3500);
  expect(await soundLayers(page)).not.toContain("fire-camp");
});
