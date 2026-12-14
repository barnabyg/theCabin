import { expect, type Page, test } from "@playwright/test";
import {
  action,
  chooseBuilding,
  pausedClock,
  plotAt,
  rewriteHomestead,
  selectTile,
  standAt,
  startFromSave,
  takeSounds,
  walkTo,
} from "./controls";
import { openWinter } from "./winter-route";

// Camp, garden, water and errand jobs, heard through the named-sound hook.

/** The labour sound names since the last read, with repeated strikes and the breath folded away. */
const labour = async (page: Page) =>
  (await takeSounds(page))
    .filter(({ group }) => group === "labour")
    .map(({ name }) => name)
    .filter((name) => name !== "settler-breath")
    .filter((name, i, names) => name !== names[i - 1]);

test("pitching, building and feeding a campfire and striking the tent each name their sound", async ({
  page,
}) => {
  await pausedClock(page);
  await startFromSave(page, (home) => {
    standAt(home, "L11");
    plotAt(home, "L11").stock.firewood = 2;
  });
  await takeSounds(page);
  await action(page, /^Pitch tent/);
  expect(await labour(page)).toEqual(["tent-pitch"]);
  await action(page, /^Build campfire/);
  expect(await labour(page)).toEqual(["campfire-build"]);
  await action(page, /^Add firewood/);
  expect(await labour(page)).toEqual(["fire-feed"]);
  await action(page, /^Strike tent/);
  expect(await labour(page)).toEqual(["tent-strike"]);
});

test("preparing a garden, sowing and harvesting each name their sound", async ({ page }) => {
  await pausedClock(page);
  await startFromSave(
    page,
    (home) => {
      standAt(home, "L11");
      home.spring.seeds.turnip = 1;
    },
    "/?rules=quick",
  );
  await action(page, /^Build menu/);
  await chooseBuilding(page, "Garden");
  await takeSounds(page);
  await selectTile(page, "L11");
  await expect(page.locator("#inspect")).toContainText("Garden");
  expect(await labour(page)).toEqual(["hoe-prepare"]);
  await action(page, /^Sow turnip/);
  expect(await labour(page)).toEqual(["seed-sow"]);
  await rewriteHomestead(page, (home) => {
    const crop = plotAt(home, "L11").site?.crop as { days: number };
    crop.days = 45;
  });
  await takeSounds(page);
  await action(page, /^Harvest turnip/);
  expect(await labour(page)).toEqual(["crop-harvest"]);
});

test("filling a pail or watering can at the stream and watering a crop each name their sound", async ({
  page,
}) => {
  await pausedClock(page);
  await startFromSave(page, (home) => {
    standAt(home, "L12");
    plotAt(home, "L11").site = {
      kind: "Garden",
      crop: { variety: "turnip", days: 0, watered: false, moist: 0 },
    };
  });
  await takeSounds(page);
  await action(page, /^Fill drinking pail/);
  expect(await labour(page)).toEqual(["stream-fill"]);
  await action(page, /^Set down drinking pail/);
  await takeSounds(page);
  await action(page, /^Fill watering can at stream/);
  expect(await labour(page)).toEqual(["stream-fill"]);
  await walkTo(page, "L11");
  await takeSounds(page);
  await action(page, /^Water crop/);
  expect(await labour(page)).toEqual(["crop-water"]);
});

test("foraging, collecting a fur and arriving at the merchant each name their sound", async ({
  page,
}) => {
  await pausedClock(page);
  await openWinter(page);
  await takeSounds(page);
  await action(page, /^Forage for food/);
  expect(await labour(page)).toEqual(["forage-brush"]);
  await walkTo(page, "N12");
  await takeSounds(page);
  await action(page, /^Collect 1 fur/);
  expect(await labour(page)).toEqual(["trap-chain"]);
  await walkTo(page, "U11");
  await takeSounds(page);
  await action(page, /^Walk to town/);
  await expect(page.locator("#town")).toBeVisible();
  expect(await labour(page)).toEqual(["town-bell"]);
  // Only arriving rings the town: the walk home is quiet.
  await action(page, /^Walk home/);
  expect(await labour(page)).toEqual([]);
});

test("whole-event sounds play once however long the job takes", async ({ page }) => {
  /** How many times each labour sound was requested since the last read. */
  const counts = async () => {
    const tally: Record<string, number> = {};
    for (const { name, group } of await takeSounds(page))
      if (group === "labour" && name !== "settler-breath") tally[name] = (tally[name] ?? 0) + 1;
    return tally;
  };
  await pausedClock(page);
  await startFromSave(page, (home) => {
    standAt(home, "L11");
    plotAt(home, "L11").stock.firewood = 2;
  });
  await takeSounds(page);
  // A 45-minute pitch, a 20-minute strike: each is one event.
  await action(page, /^Pitch tent/);
  expect(await counts()).toEqual({ "tent-pitch": 1 });
  await action(page, /^Strike tent/);
  expect(await counts()).toEqual({ "tent-strike": 1 });

  // Half an hour or more on the road still rings the town bell once on arrival.
  await openWinter(page);
  await walkTo(page, "U11");
  await takeSounds(page);
  await action(page, /^Walk to town/);
  await expect(page.locator("#town")).toBeVisible();
  expect(await counts()).toEqual({ "town-bell": 1 });
});
