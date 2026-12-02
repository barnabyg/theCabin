import { expect, test, type Page } from "@playwright/test";
import {
  openLegacyHarvest,
  action,
  fellTree,
  selectTile,
  walkTo,
  chooseBuilding,
} from "./controls";

async function plan(page: Page, kind: "Well" | "Garden" | "Pantry", tile: string) {
  await action(page, /^Build menu/);
  await expect(page.getByRole("button", { name: kind, exact: true })).toBeVisible();
  await chooseBuilding(page, kind);
  await selectTile(page, tile);
}

async function deliver(
  page: Page,
  resource: string,
  source: string,
  target: string,
  delivery: RegExp,
) {
  await walkTo(page, source);
  if (resource === "stone" && (await page.getByRole("button", { name: /^Work rock/ }).count()))
    await action(page, /^Work rock/);
  await action(page, new RegExp(`^Pick up ${resource}`));
  await walkTo(page, target);
  await action(page, delivery);
}

/** Work a realistic site until dusk ends the day, or finish it. */
async function build(page: Page, kind: "well" | "pantry", until: "dusk" | "done") {
  await walkTo(page, kind === "well" ? "H6" : "F6");
  const spell = until === "dusk" ? "Work until dusk" : "Finish";
  await action(page, new RegExp(`^Build ${kind} · ${spell}`));
}

async function waterTurnips(page: Page) {
  await walkTo(page, "G7");
  await action(page, /^Fill watering can at stream/);
  await walkTo(page, "G6");
  await action(page, /^Water crop/);
}

// First harvest builds to the realistic recipe: a 33-hour well and a 22-hour pantry, with the
// 1–6 May days giving about 13 h 40 min of daylight each. Steady play wins on day five.
test("win First harvest with a realistic well and pantry and no cabin", async ({ page }) => {
  await openLegacyHarvest(page);
  await expect(page.locator("#objective")).toHaveText(
    "Dig a well, build a pantry and store a harvest in it before frost.",
  );
  await expect(page.locator("#night")).toContainText(
    "Well · Unfinished · Pantry · Unfinished · Stored · 0 portions",
  );
  // Day 1: sow and water turnips, bring the well its four stone and dig until dusk.
  await plan(page, "Garden", "G6");
  await action(page, /^Sow turnip/);
  await waterTurnips(page);
  await plan(page, "Well", "H6");
  await expect(page.locator("#inspect")).toContainText("Work · 0:00/33:00 h");
  for (let i = 0; i < 2; i++) await deliver(page, "stone", "F3", "H6", /^Deliver to well/);
  await build(page, "well", "dusk");
  await expect(page.locator("#calendar")).toContainText("Day 2 of 6");
  // Day 2: water again and dig until dusk, saving and reopening on the way.
  await waterTurnips(page);
  await action(page, /^Save spring day/);
  await page.reload();
  await expect(page.locator("#calendar")).toContainText("Day 2 of 6");
  await build(page, "well", "dusk");
  // Day 3: gather the turnips, finish the well and fell the pantry's first four logs.
  await expect(page.locator("#calendar")).toContainText("Day 3 of 6");
  await walkTo(page, "G6");
  await action(page, /^Harvest turnip/);
  await build(page, "well", "done");
  await expect(page.locator("#night")).toContainText("Well · Ready");
  await plan(page, "Pantry", "F6");
  await expect(page.locator("#inspect")).toContainText("Outstanding · 6 logs");
  for (const tree of ["C6", "D4"]) {
    await walkTo(page, tree);
    await fellTree(page);
    for (let i = 0; i < 2; i++) await deliver(page, "logs", tree, "F6", /^Deliver to pantry/);
  }
  await action(page, /^Rest until tomorrow/);
  // Day 4: the last two logs, then build until dusk.
  await expect(page.locator("#calendar")).toContainText("Day 4 of 6");
  await walkTo(page, "C4");
  await fellTree(page);
  for (let i = 0; i < 2; i++) await deliver(page, "logs", "C4", "F6", /^Deliver to pantry/);
  await build(page, "pantry", "dusk");
  // Day 5: finish the pantry and store the turnips, with a day and a half to spare.
  await expect(page.locator("#calendar")).toContainText("Day 5 of 6");
  await build(page, "pantry", "done");
  await deliver(page, "food", "G6", "F6", /^Store harvest/);
  await expect(page.getByRole("heading", { name: "Harvest secured" })).toBeVisible();
  await expect(page.locator("#night")).toContainText(
    "Your well and pantry are ready. You stored 2 portions before frost.",
  );
  await expect(page.locator("#calendar")).toContainText("Day 5 of 6");
  await action(page, /^Save spring day/);
  await page.reload();
  await expect(page.locator("#night")).toContainText("2 portions");
  page.once("dialog", (dialog) => dialog.accept());
  await action(page, /^Discard spring save/);
  await expect(page.getByRole("heading", { name: "First winter" })).toBeVisible();
  await expect(page.locator("#calendar")).toContainText("Day 1");
});

test("carried harvest does not count as a pantry reserve at frost", async ({ page }) => {
  await openLegacyHarvest(page, "/?scenario=harvest&rules=quick");
  await plan(page, "Pantry", "F6");
  await walkTo(page, "C4");
  await fellTree(page);
  for (let i = 0; i < 2; i++) await deliver(page, "logs", "C4", "F6", /^Deliver to pantry/);
  await action(page, /^Finish pantry/);
  await plan(page, "Garden", "G6");
  await action(page, /^Sow turnip/);
  for (let i = 0; i < 2; i++) {
    await walkTo(page, "G7");
    await action(page, /^Fill watering can at stream/);
    await walkTo(page, "G6");
    await action(page, /^Water crop/);
    await action(page, /^Rest until tomorrow/);
  }
  await action(page, /^Harvest turnip/);
  await action(page, /^Pick up food/);
  await expect(page.locator("#load")).toContainText("2 food");
  for (let i = 3; i <= 6; i++) await action(page, /^Rest until tomorrow/);
  await expect(page.locator("#night")).toContainText("Frost arrived with no harvest in the pantry");
  await expect(page.locator("#night")).toContainText("The well was unfinished at frost.");
  page.once("dialog", (dialog) => dialog.accept());
  await action(page, /^Discard spring save/);
  await expect(page.getByRole("heading", { name: "First winter" })).toBeVisible();
  await expect(page.locator("#load")).toContainText("Empty");
});
