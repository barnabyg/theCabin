import { expect, type Page, test } from "@playwright/test";
import {
  action,
  cabinRecord,
  pausedClock,
  plotAt,
  standAt,
  startFromSave,
  takeSounds,
  walkTo,
} from "./controls";

// Timber and stone labour, read through the named-sound hook.

/** The names of the labour sounds requested since the last read. */
const labour = async (page: Page) =>
  (await takeSounds(page)).filter(({ group }) => group === "labour").map(({ name }) => name);

test("limbing and bucking, splitting, clearing a stump and working rock each sound different", async ({
  page,
}) => {
  await pausedClock(page);
  await page.goto("/");
  await walkTo(page, "I9");
  await action(page, /^Fell tree/);
  await takeSounds(page);
  await action(page, /^Limb and buck 2 logs · 90 min/);
  await action(page, /^Split 1 log/);
  await action(page, /^Clear stump with spade · Work 1 h/);
  const timber = await labour(page);
  await walkTo(page, "J10");
  await takeSounds(page);
  await action(page, /^Work rock with pickaxe/);
  // Longer jobs repeat their strike, so fold repeats and the settler's breath away.
  const heard = [...timber, ...(await labour(page))]
    .filter((name) => name !== "settler-breath")
    .filter((name, i, names) => name !== names[i - 1]);
  expect(heard).toEqual(["axe-buck", "work-done", "maul-split", "spade-stump", "pickaxe-on-rock"]);
});

test("logs, stone and firewood each sound different when set down", async ({ page }) => {
  await pausedClock(page);
  await startFromSave(page, (home) => {
    standAt(home, "L11");
    home.load = { ...home.load, logs: 1 };
    Object.assign(plotAt(home, "L11").stock, { stone: 1, firewood: 1 });
  });
  await takeSounds(page);
  await action(page, /^Set down log/);
  await action(page, /^Pick up stone/);
  await action(page, /^Set down stone/);
  await action(page, /^Pick up firewood/);
  await action(page, /^Set down firewood/);
  expect(await labour(page)).toEqual(["set-down-logs", "set-down-stone", "set-down-firewood"]);
});

test("delivering to a building site sounds like the material delivered", async ({ page }) => {
  await pausedClock(page);
  await startFromSave(page, (home) => {
    home.cabins = [cabinRecord(0, { delivered: { logs: 0, stone: 0 } })];
    standAt(home, "P9");
    home.load = { ...home.load, stone: 1 };
    plotAt(home, "L11").stock.logs = 1;
  });
  await takeSounds(page);
  await action(page, /^Deliver materials/);
  expect(await labour(page)).toEqual(["set-down-stone"]);
  await walkTo(page, "L11");
  await action(page, /^Pick up logs/);
  await walkTo(page, "P9");
  await takeSounds(page);
  await action(page, /^Deliver materials/);
  expect(await labour(page)).toEqual(["set-down-logs"]);
});
