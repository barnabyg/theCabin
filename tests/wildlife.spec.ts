import { expect, test } from "@playwright/test";
import { type SoundscapeInput, soundscape } from "../src/soundscape";
import { pausedClock, takeSounds } from "./controls";

// Wildlife calls drawn from a pool for the season and time of day, read through the
// named-sound hook. Calls come on the page clock, so the paused clock controls them.

const calm: Omit<SoundscapeInput, "season" | "phase"> = {
  weather: "Clear",
  inside: false,
  settler: { x: 0, z: 0 },
  fires: [],
};
const pool = (
  season: SoundscapeInput["season"],
  phase: SoundscapeInput["phase"],
  morning = false,
) => [...soundscape({ ...calm, season, phase, morning }).wildlife].sort();

test("each season calls with its own wildlife, and the time of day changes the pool", () => {
  expect(pool("Spring", "day", true)).toEqual(["cardinal", "dawn-chorus", "geese-north"]);
  expect(pool("Spring", "day")).toEqual(["cardinal", "geese-north"]);
  expect(pool("Spring", "evening")).toEqual(["spring-peepers"]);
  expect(pool("Summer", "day")).toEqual(["blue-jay", "cardinal"]);
  expect(pool("Summer", "evening")).toEqual(["cicadas", "katydids"]);
  expect(pool("Summer", "dark")).toEqual(["katydids", "whip-poor-will"]);
  expect(pool("Autumn", "day")).toEqual([
    "geese-south",
    "passenger-pigeons",
    "pileated-woodpecker",
    "woodpecker-drum",
  ]);
  expect(pool("Autumn", "dark")).toEqual(["barred-owl"]);
  // Winter is near silent by day, with owls and distant wolves at night.
  expect(pool("Winter", "day")).toEqual([]);
  expect(pool("Winter", "dark")).toEqual(["barred-owl", "wolves"]);
});

test("the last hour of daylight calls with the night's wildlife, as the campaign rests at dusk", () => {
  expect(pool("Spring", "low")).toEqual(["spring-peepers"]);
  expect(pool("Summer", "low")).toEqual(["katydids", "whip-poor-will"]);
  expect(pool("Autumn", "low")).toEqual(["barred-owl"]);
  expect(pool("Winter", "low")).toEqual(["barred-owl", "wolves"]);
  expect(pool("Thaw", "low")).toEqual(["barred-owl", "wolves"]);
});

test("wildlife calls now and then from the season's pool as time passes", async ({ page }) => {
  await pausedClock(page);
  await page.goto("/");
  await expect(page.locator("#calendar")).toContainText("Autumn");
  await page.locator("#calendar").click();
  await takeSounds(page);

  // Step the paused clock five seconds at a time for ten minutes, noting when each call comes.
  const calls: { second: number; name: string }[] = [];
  for (let second = 5; second <= 600; second += 5) {
    await page.clock.runFor(5000);
    // Wind gusts share the wilderness group; they are not wildlife.
    for (const { name, group } of await takeSounds(page))
      if (group === "wilderness" && !name.startsWith("gust-")) calls.push({ second, name });
  }
  const autumnDay = ["geese-south", "passenger-pigeons", "pileated-woodpecker", "woodpecker-drum"];
  expect(calls.length).toBeGreaterThanOrEqual(4);
  expect(calls.length).toBeLessThanOrEqual(30);
  for (const { name } of calls) expect(autumnDay).toContain(name);
  // Sparse and irregular: the gaps between calls are not all the same.
  const gaps = calls.slice(1).map((call, i) => call.second - calls[i].second);
  expect(new Set(gaps).size).toBeGreaterThan(1);
});

test("no wildlife calls before the first interaction", async ({ page }) => {
  await pausedClock(page);
  await page.goto("/");
  await expect(page.locator("#calendar")).toContainText("Autumn");
  await page.clock.runFor(300_000);
  expect((await takeSounds(page)).filter(({ group }) => group === "wilderness")).toEqual([]);
});
