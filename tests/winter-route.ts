import { expect, type Page } from "@playwright/test";
import {
  finishDeliveredCabin,
  action,
  fellTree,
  selectTile,
  walkTo,
  chooseBuilding,
  pointDoorAt,
} from "./controls";

/** Check the price on the control against the visible daylight clock. */
export async function spendDaylight(page: Page, name: RegExp, minutes: number) {
  const clock = page.locator("#clock");
  const match = /^(\d+)h (\d+)m$/.exec((await clock.textContent()) ?? "");
  if (!match) throw Error("Expected a daylight clock in hours and minutes");
  const remaining = Number(match[1]) * 60 + Number(match[2]) - minutes;
  const control = page.getByRole("button", { name });
  await expect(control).toContainText(`· ${minutes} min`);
  await control.click();
  await expect(clock).toHaveText(
    `${Math.floor(remaining / 60)}h ${String(remaining % 60).padStart(2, "0")}m`,
  );
}

export const rest = (page: Page) => action(page, /^Rest until tomorrow/);

async function deliver(page: Page, material: string, source: string, target: string, job: RegExp) {
  await walkTo(page, source);
  if (material === "stone") await action(page, /^Work rock/);
  await action(page, new RegExp(`^Pick up ${material}`));
  await walkTo(page, target);
  await action(page, job);
}

export async function buildPantry(page: Page, tile = "F6") {
  await action(page, /^Build menu/);
  await chooseBuilding(page, "Pantry");
  await selectTile(page, tile);
  await walkTo(page, "C4");
  await fellTree(page);
  // A log is dragged on its own, so the pantry's two logs take two trips.
  for (let log = 0; log < 2; log++) await deliver(page, "logs", "C4", tile, /^Deliver to pantry/);
  await action(page, /^Finish pantry/);
}

export async function buildCabin(page: Page) {
  await action(page, /^Build menu/);
  await chooseBuilding(page, "Cabin");
  await pointDoorAt(page, "L5");
  await action(page, /^Reserve footprint/);
  // Each tree gives two logs, so the cabin's four come from D4 and J2.
  for (const tree of ["D4", "J2"]) {
    await walkTo(page, tree);
    await fellTree(page);
    for (let log = 0; log < 2; log++) await deliver(page, "logs", tree, "K4", /^Deliver materials/);
  }
  await deliver(page, "stone", "E5", "K4", /^Deliver materials/);
  await finishDeliveredCabin(page);
}

/** Firewood split from one log. */
export const piecesPerLog = 2;

export async function prepareHearth(page: Page, pieces = 5) {
  const trees = ["B5", "C6"];
  let tree = "";
  let logs = 0;
  while (pieces > 0) {
    if (!logs) {
      tree = trees.shift() ?? "";
      await walkTo(page, tree);
      await fellTree(page);
      logs = 2;
    }
    await deliver(page, "logs", tree, "K4", /^Split 1 log/);
    logs--;
    const batch = Math.min(pieces, piecesPerLog);
    pieces -= batch;
    for (let piece = 0; piece < batch; piece++) await action(page, /^Add firewood/);
  }
}

export async function storeWater(page: Page) {
  for (let load = 0; load < 2; load++) {
    await walkTo(page, "G7");
    await action(page, /^Draw stream water/);
    await action(page, /^Draw stream water/);
    await walkTo(page, "F6");
    await action(page, /^Store drinking water/);
  }
}

export async function sowSquash(page: Page) {
  await walkTo(page, "P6");
  await spendDaylight(page, /^Walk to town/, 30);
  await action(page, /^Buy 1 squash seed · 3 coins/);
  await expect(page.locator("#purse")).toHaveText("1 coin");
  await spendDaylight(page, /^Walk home/, 30);
  await action(page, /^Build menu/);
  await chooseBuilding(page, "Garden");
  await selectTile(page, "G6");
  await spendDaylight(page, /^Sow squash/, 4);
  await expect(page.locator("#seeds")).toHaveText("0 turnip · 0 squash");
}

export async function waterAndRest(page: Page) {
  await walkTo(page, "G7");
  await action(page, /^Draw stream water/);
  await walkTo(page, "G6");
  await spendDaylight(page, /^Water crop/, 2);
  await expect(page.locator("#load")).toContainText("Empty");
  await rest(page);
}

/** Days one to three: sow squash, build the pantry and cabin, and water the crop each day. */
export async function buildHomestead(page: Page) {
  await sowSquash(page);
  await waterAndRest(page);
  await buildPantry(page);
  await waterAndRest(page);
  await buildCabin(page);
  await waterAndRest(page);
}

/** From day four: load the hearth, harvest and store food and water, and rest into winter. */
export async function stockForWinter(page: Page, pieces = 5) {
  await prepareHearth(page, pieces);
  await waterAndRest(page);
  await action(page, /^Harvest squash/);
  for (let load = 0; load < 3; load++) await deliver(page, "food", "G6", "F6", /^Store harvest/);
  await storeWater(page);
  await rest(page);
  await rest(page);
  await expect(page.locator("#calendar")).toContainText("Winter · Day 7");
  await walkTo(page, "K4");
}
