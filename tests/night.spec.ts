import { expect, test, type Page } from "@playwright/test";
import { action, fellTree, walkTo } from "./controls";

import { startFromSave, standAt, cabinRecord } from "./controls";

/** Fell and buck D4, drag `logs` of its logs to the tent at G6 and split each there. */
async function splitAtCamp(page: Page, logs: number) {
  await walkTo(page, "D4");
  await fellTree(page);
  for (let log = 0; log < logs; log++) {
    await walkTo(page, "D4");
    await action(page, /^Pick up logs/);
    await walkTo(page, "G6");
    await action(page, /^Split 1 log → 3 firewood · 105 min/);
  }
}

test("camp guidance and the build menu are available together", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#tutorial-step")).toContainText("Pitch your tent");
  await expect(page.locator("#build")).toBeVisible();
});

test("a warm night completes the camp lesson and the save remembers it", async ({ page }) => {
  await page.goto("/");
  const step = page.locator("#tutorial-step");
  await expect(step).toContainText("1 of 5");
  await step.click();
  await expect(page.locator("#tutorial-hint")).toBeHidden();
  await action(page, /^Pitch tent/);
  await expect(step).toContainText("2 of 5");
  await step.click();
  await expect(page.locator("#tutorial-hint")).toContainText("G6");
  await action(page, /^Build campfire/);
  await expect(step).toContainText("3 of 5");
  await splitAtCamp(page, 1);
  await expect(step).toContainText("4 of 5");
  await action(page, /^Add firewood/);
  await action(page, /^Light campfire/);
  await expect(step).toContainText("5 of 5");
  await action(page, /^Rest until tomorrow/);
  await expect(step).toContainText("Tutorial complete");
  await action(page, /^Save First winter/);
  await page.reload();
  await expect(step).toContainText("Tutorial complete");
});

test("shared storage feeds the tent across nights", async ({ page }) => {
  await page.goto("/");
  await walkTo(page, "H6");
  await action(page, /^Mark storage area/);
  await walkTo(page, "G6");
  await action(page, /^Pitch tent/);
  await action(page, /^Build campfire/);
  await splitAtCamp(page, 1);
  await action(page, /^Add firewood/);
  await action(page, /^Light campfire/);
  await action(page, /^Pick up firewood/);
  await walkTo(page, "H6");
  await action(page, /^Set down/);
  await walkTo(page, "G6");
  await action(page, /^Rest until tomorrow/);
  await action(page, /^Rest until tomorrow/);
  await expect(page.locator("#calendar")).toContainText("Day 3");
  await expect(page.locator("#inspect")).toContainText("Campfire · 1 firewood · Lit");
});

test("sleeping outside does not complete the camp lesson", async ({ page }) => {
  await page.goto("/");
  await action(page, /^Rest until tomorrow/);
  await expect(page.locator("#tutorial-step")).toContainText("1 of 5");
});

for (const lit of [true, false])
  test(`autumn cabin rest with lit hearth ${lit}`, async ({ page }) => {
    await startFromSave(
      page,
      (home) => {
        standAt(home, "K4");
        home.cabins = [cabinRecord(5, { hearth: { fuel: 2, lit } })];
      },
      "/?rules=quick",
    );
    await action(page, /^Rest until tomorrow/);
    await expect(page.locator("#calendar")).toContainText("Day 2");
    await expect(page.locator("#inspect")).toContainText(lit ? "1 firewood" : "2 firewood");
  });
