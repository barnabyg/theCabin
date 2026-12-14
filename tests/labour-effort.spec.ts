import { expect, type Page, test } from "@playwright/test";
import {
  action,
  cabinRecord,
  cabinStages,
  pausedClock,
  plotAt,
  standAt,
  startFromSave,
  takeSounds,
} from "./controls";

// Building stages and labour that lasts, heard through the named-sound hook.

/** The labour sounds requested since the last read, leaving out the settler's breath. */
const work = async (page: Page) =>
  (await takeSounds(page))
    .filter(({ group, name }) => group === "labour" && name !== "settler-breath")
    .map(({ name }) => name);

const count = (names: string[], name: string) => names.filter((n) => n === name).length;

test("each cabin stage has its own sound, settles when built and the cabin settles most", async ({
  page,
}) => {
  await pausedClock(page);
  await startFromSave(
    page,
    (home) => {
      standAt(home, "P9");
      home.cabins = [cabinRecord(0)];
    },
    "/?rules=quick",
  );
  await takeSounds(page);
  const strikes: string[] = [];
  for (const [i, stage] of cabinStages.entries()) {
    await action(page, new RegExp(`^${stage} · Finish`));
    const names = await work(page);
    const finish = i === cabinStages.length - 1 ? "cabin-finished" : "stage-settle";
    expect(names.at(-1)).toBe(finish);
    const stageStrikes = new Set(names.slice(0, -1));
    expect(stageStrikes.size).toBe(1);
    strikes.push(...stageStrikes);
  }
  expect(new Set(strikes).size).toBe(cabinStages.length);
  for (const name of strikes) expect(["stage-settle", "cabin-finished"]).not.toContain(name);
});

test("an hour of building strikes more often than a few minutes, up to a cap, and only finishing settles", async ({
  page,
}) => {
  await pausedClock(page);
  await startFromSave(
    page,
    (home) => {
      standAt(home, "P9");
      Object.assign(home, {
        cabins: [cabinRecord(0)],
        daylight: 7,
        tent: { pitched: { x: 10, y: 5 }, campfire: { fuel: 1, lit: true } },
      });
    },
    "/?rules=quick",
  );
  await takeSounds(page);
  await action(page, /^Set footings and sills · Work until dusk · 4 min/);
  const brief = await work(page);
  expect(brief).toHaveLength(1);
  const [strike] = brief;

  await startFromSave(
    page,
    (home) => {
      standAt(home, "P9");
      home.daylight = 600;
      home.cabins = [cabinRecord(0, { rules: "realistic", delivered: { logs: 4, stone: 6 } })];
    },
    "/?rules=realistic",
  );
  await takeSounds(page);
  await action(page, /^Set footings and sills · Work 1 h · 60 min/);
  const hour = await work(page);
  expect(count(hour, strike)).toBeGreaterThan(1);
  expect(hour).toEqual(hour.filter((name) => name === strike));

  await action(page, /^Set footings and sills · Work until dusk/);
  const day = await work(page);
  expect(count(day, strike)).toBeGreaterThan(count(hour, strike));
  expect(count(day, strike)).toBeLessThanOrEqual(5);
  expect(day).not.toContain("stage-settle");
});

test("a finished outbuilding plays its building sound, then settles", async ({ page }) => {
  await pausedClock(page);
  await startFromSave(
    page,
    (home) => {
      standAt(home, "M11");
      plotAt(home, "M11").site = { kind: "Well", delivered: 4, complete: false };
    },
    "/?rules=quick",
  );
  await takeSounds(page);
  await action(page, /^Finish well/);
  const names = await work(page);
  expect(names.at(-1)).toBe("stage-settle");
  expect(names.slice(0, -1).length).toBeGreaterThan(0);
  expect(names.slice(0, -1)).not.toContain("stage-settle");
});
