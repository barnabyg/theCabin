import { expect, test, type Page } from "@playwright/test";
import { action, fellTree, hoverTile, setCamera, walkTo } from "./controls";

import { startFromSave, standAt, cabinRecord } from "./controls";

/** Fell and buck I9, drag `logs` of its logs to the tent at L11 and split each there. */
async function splitAtCamp(page: Page, logs: number) {
  await walkTo(page, "I9");
  await fellTree(page);
  for (let log = 0; log < logs; log++) {
    await walkTo(page, "I9");
    await action(page, /^Pick up logs/);
    await walkTo(page, "L11");
    await action(page, /^Split 1 log → 3 firewood · 105 min/);
  }
}

test("camp guidance and the build menu are available together", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#tutorial-step")).toContainText("Pitch your tent");
  await expect(page.locator("#build")).toBeVisible();
});

test("a warm night unlocks the garden lesson and the save remembers it", async ({ page }) => {
  await page.goto("/");
  const step = page.locator("#tutorial-step");
  await expect(step).toContainText("1 of 5");
  await step.click();
  await expect(page.locator("#tutorial-hint")).toBeHidden();
  await action(page, /^Pitch tent/);
  await expect(step).toContainText("2 of 5");
  await step.click();
  await expect(page.locator("#tutorial-hint")).toContainText("L11");
  await action(page, /^Build campfire/);
  await expect(step).toContainText("3 of 5");
  await splitAtCamp(page, 1);
  await expect(step).toContainText("4 of 5");
  await action(page, /^Add firewood/);
  await action(page, /^Light campfire/);
  await expect(step).toContainText("Fetch drinking water");
  const hint = page.locator("#tutorial-hint");
  await expect(hint).toContainText("Fill drinking pail");
  await expect(hint).not.toContainText("Rest until tomorrow");
  await walkTo(page, "L12");
  await action(page, /^Fill drinking pail/);
  await walkTo(page, "L11");
  await action(page, /^Set down drinking pail/);
  await expect(step).toContainText("Camp is ready");
  await expect(hint).toContainText("spare daylight");
  await action(page, /^Rest until tomorrow/);
  await expect(page.locator("#inspect")).toContainText("Drinking pail · 3 drinks");
  await expect(step).toContainText("Buy turnip seed");
  await action(page, /^Save First winter/);
  await page.reload();
  await expect(step).toContainText("Buy turnip seed");
});

test("camp directions lead to the log outside the clearing", async ({ page }) => {
  await page.goto("/");
  await action(page, /^Pitch tent/);
  await action(page, /^Build campfire/);
  const hint = page.locator("#tutorial-hint");
  await expect(hint).toContainText("K4 (outside the clearing)");
  await expect(hint).toContainText("↑ 7, ← 1");
  await hoverTile(page, "P9");
  const tip = page.locator("#plan-tip");
  await expect(tip).toHaveText(/^P9 · \d+ min walk$/);
  await setCamera(page, { x: 5.5, z: -1.5, pitch: 1.1 });
  await hoverTile(page, "K4");
  await expect(tip).toHaveText(/^K4 · \d+ min walk · 1 log$/);
  for (let i = 0; i < 7; i++) await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowLeft");
  await expect(hint).toHaveText("Pick up logs and drag one back to camp.");
  await action(page, /^Pick up logs/);
  await expect(page.locator("#load")).toHaveText("1 log (1/1)");
});

test("shared storage feeds the tent across nights", async ({ page }) => {
  await page.goto("/");
  await walkTo(page, "M11");
  await action(page, /^Mark storage area/);
  await walkTo(page, "L11");
  await action(page, /^Pitch tent/);
  await action(page, /^Build campfire/);
  await splitAtCamp(page, 1);
  await action(page, /^Add firewood/);
  await action(page, /^Light campfire/);
  await action(page, /^Pick up firewood/);
  await walkTo(page, "M11");
  await action(page, /^Set down/);
  await walkTo(page, "L11");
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
        standAt(home, "P9");
        home.cabins = [cabinRecord(5, { hearth: { fuel: 2, lit } })];
      },
      "/?rules=quick",
    );
    await action(page, /^Rest until tomorrow/);
    await expect(page.locator("#calendar")).toContainText("Day 2");
    await expect(page.locator("#inspect")).toContainText(lit ? "1 firewood" : "2 firewood");
  });
