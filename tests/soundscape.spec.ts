import { expect, test } from "@playwright/test";
import { riverLevel, type SoundscapeInput, soundscape } from "../src/soundscape";
import { windDrift, windDriftRange, windGusts } from "../src/wind-gusts";
import {
  action,
  pausedClock,
  plotAt,
  soundLayers,
  soundState,
  standAt,
  takeSounds,
} from "./controls";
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

test("recorded gusts come and go over the wind, with lulls between them", async ({ page }) => {
  await pausedClock(page);
  await page.goto("/");
  await expect(page.locator("#objective")).toContainText("thaw");
  await page.locator("#calendar").click();
  await expect.poll(async () => (await soundLayers(page)).sort()).toEqual(["river", "wind-leaves"]);
  await takeSounds(page);

  // Step the paused clock a second at a time for two minutes, noting when each gust comes.
  const gusts: { second: number; name: string; pitch: number; gain: number; pan: number }[] = [];
  for (let second = 1; second <= 120; second++) {
    await page.clock.runFor(1000);
    for (const { name, pitch, gain, pan } of await takeSounds(page))
      if (name.startsWith("gust-")) gusts.push({ second, name, pitch, gain, pan });
  }
  expect(gusts.length).toBeGreaterThanOrEqual(5);
  for (const { name } of gusts) expect(name).toMatch(/^gust-leaves-[1-5]$/);
  expect(new Set(gusts.map(({ name }) => name)).size).toBeGreaterThanOrEqual(4);
  // Each gust varies a little in pitch, loudness and where it comes from.
  for (const key of ["pitch", "gain", "pan"] as const)
    expect(new Set(gusts.map((gust) => gust[key])).size).toBeGreaterThan(1);
  for (const { pitch } of gusts) expect(Math.abs(pitch - 1)).toBeLessThanOrEqual(0.06);
  // Lulls of several seconds separate the gusts, at uneven intervals.
  const gaps = gusts.slice(1).map((gust, i) => gust.second - gusts[i].second);
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(8);
  expect(new Set(gaps).size).toBeGreaterThan(1);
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

test("the river is loud beside the water and close to silent across the clearing", () => {
  // The camera's distance in tiles from the middle of the river: about 4 at the water's
  // edge, and about 11 from the clearing's north edge, seven rows above the bank.
  expect(riverLevel(4)).toBeGreaterThanOrEqual(0.9);
  expect(riverLevel(11)).toBeLessThanOrEqual(0.1);
  expect(riverLevel(7)).toBeLessThan(riverLevel(5));
});

/** A gust signal from 0 (lull) to 1 that rises every 3.5 s, like the one that moves the trees. */
const signal = (second: number) => 0.5 + 0.5 * Math.sin((second * 2 * Math.PI) / 3.5);

/** Run the gust timer over `seconds` in 250 ms ticks, as the scene does, noting each gust. */
function listen(kind: "leaves" | "bare", seconds: number) {
  const timer = windGusts();
  const heard: { second: number; name: string; strength: number; rising: boolean }[] = [];
  for (let tick = 0; tick <= seconds * 4; tick++) {
    const second = tick / 4;
    const name = timer(second, signal(second), kind);
    if (name)
      heard.push({
        second,
        name,
        strength: signal(second),
        rising: signal(second) > signal(second - 0.25),
      });
  }
  return heard;
}

test("gusts sound as the gust signal rises, with lulls between them", () => {
  const gusts = listen("leaves", 600);
  expect(gusts.length).toBeGreaterThanOrEqual(20);
  for (const gust of gusts) {
    expect(gust.rising).toBe(true);
    expect(gust.strength).toBeGreaterThan(0.5);
  }
  // Each 3–8 s gust is followed by a lull of several seconds, at uneven intervals.
  const gaps = gusts.slice(1).map((gust, i) => gust.second - gusts[i].second);
  expect(Math.min(...gaps)).toBeGreaterThanOrEqual(8);
  expect(new Set(gaps).size).toBeGreaterThan(1);
});

test("each wind draws its gusts from at least four recordings, never twice in a row", () => {
  for (const kind of ["leaves", "bare"] as const) {
    const names = listen(kind, 600).map(({ name }) => name);
    expect(new Set(names.slice(0, 5)).size).toBeGreaterThanOrEqual(4);
    for (const name of names) expect(name).toMatch(new RegExp(`^gust-${kind}-`));
    for (let i = 1; i < names.length; i++) expect(names[i]).not.toBe(names[i - 1]);
  }
});

/** A small repeatable random source, so a drift is the same on every run. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

test("the wind's steady level drifts slowly instead of pumping with the swaying plants", () => {
  // The plants sway at about 0.3 and 0.65 Hz. Following that made the wind chug like a steam
  // train, so the level wanders over many seconds instead, from near quiet to full. Seeded
  // drifts keep the check the same on every run.
  for (const seed of [1, 2, 3, 4, 5]) {
    const drift = windDrift(seeded(seed));
    const levels: number[] = [];
    for (let tick = 0; tick <= 240 * 4; tick++) levels.push(drift(tick / 4));
    for (const level of levels) {
      expect(level).toBeGreaterThanOrEqual(windDriftRange[0]);
      expect(level).toBeLessThanOrEqual(windDriftRange[1]);
    }
    // Never more than a gentle change from one second to the next. The steepest possible is
    // the whole range eased over the shortest 8 s glide: about 0.13 a second.
    for (let i = 4; i < levels.length; i++)
      expect(Math.abs(levels[i] - levels[i - 4])).toBeLessThanOrEqual(0.13);
    // Yet over four minutes it rises and falls well across its range.
    expect(Math.max(...levels) - Math.min(...levels)).toBeGreaterThanOrEqual(0.3);
  }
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
