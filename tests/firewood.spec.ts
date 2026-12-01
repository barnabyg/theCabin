import { expect, test } from "@playwright/test";
import {
  openLegacyHarvest,
  action,
  fellTree,
  plotAt,
  rewriteSave,
  selectTile,
  standAt,
} from "./controls";

test("split the gathered timber a log at a time and haul the resulting firewood", async ({
  page,
}) => {
  await page.goto("/?scenario=camp");
  await selectTile(page, "D4");
  await page.getByRole("button", { name: /Walk here/ }).click();
  await fellTree(page);
  await page.getByRole("button", { name: /Pick up logs/ }).click();
  // A five-minute walk, felling, limbing and bucking, and a pick-up.
  await expect(page.locator("#clock")).toHaveText("8h 08m");
  // A log splits into firewood for three ordinary nights in an hour and three quarters.
  const splitOne = page.getByRole("button", { name: "Split 1 log → 3 firewood · 105 min" });
  const splitPair = page.getByRole("button", { name: "Split 2 logs → 6 firewood · 210 min" });
  await expect(splitOne).toBeEnabled();
  await expect(splitPair).toBeEnabled();
  await splitOne.click();
  // The carried log is split first.
  await expect(page.locator("#load")).toHaveText("Empty (0/2)");
  await expect(page.locator("#inspect")).toContainText("1 log, 3 firewood");
  await expect(page.locator("#clock")).toHaveText("6h 23m");
  await expect(splitPair).toBeDisabled();
  await splitOne.click();
  await expect(page.locator("#inspect")).toContainText("On the ground · 6 firewood");
  await expect(page.locator("#clock")).toHaveText("4h 38m");
  await action(page, /^Pick up firewood/);
  await expect(page.locator("#load")).toContainText("2 firewood (2/2)");
  await expect(page.locator("#inspect")).toContainText("On the ground · 4 firewood");
  await page.keyboard.press("ArrowRight");
  await page.getByRole("button", { name: /^Set down firewood/ }).click();
  await expect(page.locator("#inspect")).toContainText("On the ground · 2 firewood");
  await expect(page.locator("#load")).toContainText("Empty");
});

test("splitting never runs past dusk", async ({ page }) => {
  await openLegacyHarvest(page, "/?scenario=harvest&rules=quick");
  // Stand at D4 on the save with one log and 100 minutes of daylight left.
  await rewriteSave(page, "harvest", (save) => {
    save.daylight = 100;
    standAt(save, "D4");
    plotAt(save, "D4").stock.logs = 1;
  });
  const split = page.getByRole("button", { name: "Split 1 log → 3 firewood · 105 min" });
  await expect(split).toBeDisabled();
  await expect(split).toHaveAccessibleDescription("Needs 105 min, 100 left");
});
