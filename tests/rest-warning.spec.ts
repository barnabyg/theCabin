import { expect, test } from "@playwright/test";
import {
  action,
  at,
  cabinRecord,
  pausedClock,
  plotAt,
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
  const warnings: string[] = [];
  let proceed = false;
  page.on("dialog", async (dialog) => {
    warnings.push(dialog.message());
    if (proceed) await dialog.accept();
    else await dialog.dismiss();
  });
  await action(page, /^Set footings and sills · Finish/);
  expect(warnings[0]).toContain("leaves 1 min before dusk");
  expect(warnings[0]).toContain("K6 takes 2 min");
  await expect(page.locator("#clock")).toHaveText("0h 11m");
  await expect(page.locator("#inspect")).toContainText("Blueprint");
  proceed = true;
  await page.locator("#cabin-next").click();
  expect(warnings).toHaveLength(2);
  await expect(page.locator("#clock")).toHaveText("0h 01m");
  await expect(page.locator("#inspect")).toContainText("Sills set");
});

test("a job can leave exactly the walk home to a lit tent", async ({ page }) => {
  await startFromSave(page, "winter", (home) => {
    standAt(home, "K4");
    home.cabins = [cabinRecord(0)];
    home.tent = { pitched: at("K6"), campfire: { fuel: 1, lit: true } };
    home.daylight = 12;
  });
  await page.locator("#cabin-next").click();
  await expect(page.locator("#clock")).toHaveText("0h 02m");
  await walkTo(page, "K6");
  await expect(page.locator("#night")).toContainText("woke rested");
});

test("collecting a log checks the slower walk back before changing the load", async ({ page }) => {
  await startFromSave(page, "winter", (home) => {
    standAt(home, "H6");
    plotAt(home, "H6").stock.logs = 1;
    home.tent = { pitched: at("K6"), campfire: { fuel: 1, lit: true } };
    home.daylight = 9;
  });
  let warning = "";
  page.once("dialog", async (dialog) => {
    warning = dialog.message();
    await dialog.dismiss();
  });
  await action(page, /^Pick up logs/);
  expect(warning).toContain("K6 takes 9 min");
  await expect(page.locator("#clock")).toHaveText("0h 09m");
  await expect(page.locator("#load")).toHaveText("Empty (0/2)");
});

test("a long autumn building order pauses with time to prepare a cold camp", async ({ page }) => {
  await pausedClock(page);
  await startFromSave(page, "winter", (home) => {
    standAt(home, "K4");
    home.cabins = [cabinRecord(0)];
    home.tent = { pitched: at("K6") };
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
