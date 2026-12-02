import { expect, test } from "@playwright/test";
import {
  action,
  at,
  cabinRecord,
  frameClearing,
  pausedClock,
  plotAt,
  rightClickTile,
  walkTo,
  standAt,
  startFromSave,
} from "./controls";

test("a cabin job asks before spending the walk home and can be cancelled or continued", async ({
  page,
}) => {
  await startFromSave(page, "winter", (home) => {
    standAt(home, "K4");
    home.cabins = [cabinRecord(0)];
    home.tent = { pitched: at("K6"), campfire: { fuel: 2, lit: true } };
    home.daylight = 11;
  });
  await action(page, /^Set footings and sills · Finish/);
  const dialog = page.getByRole("dialog", { name: "Daylight is running short" });
  await expect(dialog).toContainText("leaves 1 min before dusk");
  await expect(dialog).toContainText("K6 takes 2 min");
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("button", { name: /^Set footings and sills · Finish/ }),
  ).toBeFocused();
  await expect(page.locator("#clock")).toHaveText("0h 11m");
  await expect(page.locator("#inspect")).toContainText("Blueprint");
  await action(page, /^Set footings and sills · Finish/);
  await action(page, /^Continue anyway$/);
  await expect(page.locator("#clock")).toHaveText("0h 01m");
  await expect(page.locator("#inspect")).toContainText("Sills set");
});

test("work until dusk leaves time to walk back to the tent with a load", async ({ page }) => {
  await startFromSave(page, "winter", (home) => {
    standAt(home, "K4");
    home.cabins = [cabinRecord(0)];
    home.tent = { pitched: at("K6"), campfire: { fuel: 1, lit: true } };
    Object.assign(plotAt(home, "K6").stock, { food: 1, water: 1 });
    home.load.logs = 1;
    home.daylight = 9;
  });
  await expect(page.locator("#cabin-next")).toHaveAccessibleName(
    "Next step · Set footings and sills · Work until dusk · 2 min",
  );
  await action(page, /^Set footings and sills · Work until dusk · 2 min$/);
  await expect(page.locator("#clock")).toHaveText("0h 07m");
  await expect(page.locator("#inspect")).toContainText("0:02/0:10 h worked");
  await walkTo(page, "K6");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("#clock")).toHaveText("0h 01m");
  await expect(page.locator("#calendar")).toHaveText(/Autumn · Day 1\b/);
  await action(page, /^Rest until tomorrow/);
  await expect(page.locator("#calendar")).toHaveText(/Autumn · Day 2\b/);
  await expect(page.locator("#night")).toContainText("woke rested");
});

test("work until dusk leaves time to reach any tile of a supplied cabin past a closer tent", async ({
  page,
}) => {
  await startFromSave(page, "winter", (home) => {
    standAt(home, "H6");
    plotAt(home, "H6").timber = "Felled";
    home.cabins = [cabinRecord(5, { hearth: { fuel: 2, lit: true } })];
    Object.assign(plotAt(home, "K4").stock, { food: 2, water: 2 });
    home.tent = { pitched: at("G6"), campfire: { fuel: 1, lit: true } };
    home.daylight = 20;
  });
  await expect(page.locator("#night")).toContainText("Return to the cabin at K5");
  await action(page, /^Limb and buck until dusk/);
  await expect(page.locator("#clock")).toHaveText("0h 08m");
  await walkTo(page, "M4");
  await expect(page.locator("#clock")).toHaveText("0h 01m");
  await action(page, /^Rest until tomorrow/);
  await expect(page.locator("#night")).toContainText("woke rested");
});

test("a detour toward the cabin warns before spending the walk home", async ({ page }) => {
  await startFromSave(page, "winter", (home) => {
    standAt(home, "H6");
    home.cabins = [cabinRecord(5, { hearth: { fuel: 2, lit: true } })];
    home.daylight = 10;
  });
  await walkTo(page, "L1");
  await expect(page.getByRole("dialog")).toContainText("leaves 1 min before dusk");
  await action(page, /^Cancel$/);
  await expect(page.locator("#clock")).toHaveText("0h 10m");
});

test("a fixed job warns when the walk home would spend the last minute", async ({ page }) => {
  await startFromSave(page, "winter", (home) => {
    standAt(home, "K4");
    home.cabins = [cabinRecord(0)];
    home.tent = { pitched: at("K6"), campfire: { fuel: 1, lit: true } };
    home.daylight = 12;
  });
  await action(page, /^Set footings and sills · Finish/);
  await expect(page.getByRole("dialog")).toContainText("Keep 1 min to choose Rest until tomorrow");
  await action(page, /^Cancel$/);
  await expect(page.locator("#clock")).toHaveText("0h 12m");
});

test("after felling and bucking, a right-click home leaves the choice to sleep", async ({
  page,
}) => {
  await startFromSave(page, "winter", (home) => {
    standAt(home, "D4");
    Object.assign(plotAt(home, "G6").stock, { food: 1, water: 1 });
    home.load.firewood = 1;
    home.tent = { pitched: at("G6"), campfire: { fuel: 1, lit: true } };
    home.daylight = 55;
  });
  await action(page, /^Fell tree/);
  await action(page, /^Limb and buck until dusk · 9 min$/);
  await frameClearing(page);
  await rightClickTile(page, "G6");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("#clock")).toHaveText("0h 01m");
  await action(page, /^Rest until tomorrow/);
  await expect(page.locator("#night")).toContainText("woke rested");
});

test("collecting a log checks the slower walk back before changing the load", async ({ page }) => {
  await startFromSave(page, "winter", (home) => {
    standAt(home, "H6");
    plotAt(home, "H6").stock.logs = 1;
    home.tent = { pitched: at("K6"), campfire: { fuel: 1, lit: true } };
    home.daylight = 9;
  });
  await action(page, /^Pick up logs/);
  await expect(page.getByRole("dialog")).toContainText("K6 takes 9 min");
  await action(page, /^Cancel$/);
  await expect(page.locator("#clock")).toHaveText("0h 09m");
  await expect(page.locator("#load")).toHaveText("Empty (0/2)");
});

test("bucking until dusk leaves the walk home and an hour to prepare a cold tent", async ({
  page,
}) => {
  await startFromSave(page, "winter", (home) => {
    standAt(home, "D4");
    plotAt(home, "D4").timber = "Felled";
    home.tent = { pitched: at("G6") };
    home.daylight = 85;
  });
  await action(page, /^Limb and buck until dusk · 19 min$/);
  await expect(page.locator("#clock")).toHaveText("1h 06m");
  await expect(page.locator("#inspect")).toContainText("0:19/1:30 h worked");
  await expect(page.getByRole("button", { name: /until dusk/i })).toHaveCount(0);
  await walkTo(page, "G6");
  await expect(page.locator("#clock")).toHaveText("1h 01m");
});

test("a long autumn building order pauses with time to prepare a cold camp", async ({ page }) => {
  await pausedClock(page);
  await startFromSave(page, "winter", (home) => {
    standAt(home, "K4");
    home.cabins = [cabinRecord(0)];
    home.tent = { pitched: at("K6") };
    Object.assign(plotAt(home, "K6").stock, { food: 1, water: 1 });
    home.daylight = 70;
  });
  await action(page, /^Work on cabin until stage done/);
  await page.clock.runFor(3200);
  await expect(page.locator("#haul-summary")).toContainText("Paused");
  await expect(page.locator("#message")).toContainText("light the fire");
  await expect(page.locator("#clock")).toHaveText("1h 02m");
  await expect(page.locator("#calendar")).toContainText("Day 1");
});

test("repeat hauling pauses before loading and can be resumed for the evening", async ({
  page,
}) => {
  await pausedClock(page);
  await startFromSave(page, "winter", (home) => {
    standAt(home, "H6");
    home.cabins = [cabinRecord(0, { delivered: { logs: 0, stone: 0 } })];
    plotAt(home, "H6").stock.logs = 1;
    home.tent = { pitched: at("K6") };
    home.daylight = 40;
  });
  await action(page, /^Repeat haul · logs/);
  await expect(page.locator("#message")).toContainText("Paused before load logs");
  await expect(page.locator("#clock")).toHaveText("0h 40m");
  await expect(page.locator("#load")).toHaveText("Empty (0/2)");
  await action(page, /^Resume haul/);
  await expect(page.locator("#clock")).toHaveText("0h 39m");
  await expect(page.locator("#load")).toContainText("1 log");
});
