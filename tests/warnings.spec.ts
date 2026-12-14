import { expect, type Page, test } from "@playwright/test";
import { type SoundscapeInput, soundscape } from "../src/soundscape";
import { action, pausedClock, selectTile, soundLayers, standAt, takeSounds } from "./controls";
import { day, finishedCabin, openWinter, rest, setDay } from "./winter-route";

// The world's own warnings, read through the named-sound hook: a wolf howls as daylight runs
// short, and a fire burning low as night falls (the last hour of daylight, or dark) thins
// while the wind rises.

const hearthBeside = (fuel: number): SoundscapeInput => ({
  season: "Autumn",
  weather: "Clear",
  phase: "dark",
  inside: true,
  settler: { x: 9.5, z: 9.5 },
  fires: [{ kind: "hearth", x: 10, z: 9, fuel }],
});
/** Walk to the tile, past the warning that daylight is running short. */
async function walk(page: Page, code: string) {
  await selectTile(page, code);
  await action(page, /^Walk here/);
  const anyway = page.getByRole("button", { name: "Continue anyway" });
  if (await anyway.isVisible()) await anyway.click();
}
const layers = (input: SoundscapeInput) => Object.keys(soundscape(input).layers).sort();

test("a fire burning low at night thins its crackle and the wind rises", () => {
  expect(layers(hearthBeside(1))).toEqual(["fire-low", "river", "wind-leaves", "wind-rising"]);
  // A well-fed fire at night, or a low one before the last hour of daylight, crackles as usual under a steady wind.
  expect(layers(hearthBeside(4))).toEqual(["fire-hearth", "river", "wind-leaves"]);
  expect(layers({ ...hearthBeside(1), phase: "low" })).toContain("fire-low");
  expect(layers({ ...hearthBeside(1), phase: "evening" })).toEqual([
    "fire-hearth",
    "river",
    "wind-leaves",
  ]);
});

test("a low hearth at night reports the thinning fire and rising wind", async ({ page }) => {
  await pausedClock(page);
  await openWinter(page, ({ market: { homestead } }) => {
    setDay(homestead, day.winter - 3, 30);
    finishedCabin(homestead, 1, true);
    standAt(homestead, "P9");
  });
  // Night is falling: the clock shows its last hour, and the hearth has one piece left.
  await expect(page.locator("#daylight")).toHaveAttribute("data-phase", "low");
  await page.locator("#calendar").click();
  await expect.poll(() => soundLayers(page)).toContain("fire-low");
  const playing = await soundLayers(page);
  expect(playing).toContain("wind-rising");
  expect(playing).not.toContain("fire-hearth");
});

test("a lone wolf howls once as the last hour of daylight begins", async ({ page }) => {
  await pausedClock(page);
  await openWinter(page, ({ market: { homestead } }) => {
    setDay(homestead, 2, 61);
    standAt(homestead, "H9");
  });
  await page.locator("#calendar").click();
  await takeSounds(page);
  const howls = async () => (await takeSounds(page)).filter(({ name }) => name === "sunset-howl");

  await walk(page, "L9");
  await expect(page.locator("#daylight")).toHaveAttribute("data-phase", "low");
  expect(await howls()).toEqual([expect.objectContaining({ group: "cues", audible: true })]);
  // Further work in the same evening stays quiet.
  await walk(page, "L7");
  await expect(page.locator("#daylight")).toHaveAttribute("data-phase", "low");
  expect(await howls()).toEqual([]);
});

test("the wolf still howls when the evening's work runs on past dusk", async ({ page }) => {
  await pausedClock(page);
  await openWinter(page, ({ market: { homestead } }) => {
    setDay(homestead, 2, 90);
    standAt(homestead, "H9");
  });
  await expect(page.locator("#daylight")).toHaveAttribute("data-phase", "evening");
  await page.locator("#calendar").click();
  await takeSounds(page);

  // Resting from the evening carries the day straight past its last hour.
  await rest(page);
  await expect(page.locator("#daylight")).toHaveAttribute("data-phase", "day");
  const howls = (await takeSounds(page)).filter(({ name }) => name === "sunset-howl");
  expect(howls).toEqual([expect.objectContaining({ audible: true })]);
});

test("a game restored in the last hour of daylight howls once sound can play", async ({ page }) => {
  await pausedClock(page);
  await openWinter(page, ({ market: { homestead } }) => {
    setDay(homestead, 2, 30);
    standAt(homestead, "H9");
  });
  await expect(page.locator("#daylight")).toHaveAttribute("data-phase", "low");
  await takeSounds(page);

  // The first interaction starts audio, and the waiting howl plays then, once.
  await page.locator("#calendar").click();
  const howls = (await takeSounds(page)).filter(({ name }) => name === "sunset-howl");
  expect(howls).toEqual([expect.objectContaining({ audible: true })]);
  await page.locator("#calendar").click();
  expect((await takeSounds(page)).filter(({ name }) => name === "sunset-howl")).toEqual([]);
});
