import { expect, test } from "@playwright/test";
import { action, fellTree, selectTile } from "./controls";

test("split the gathered timber a log at a time and haul the resulting firewood", async ({
  page,
}) => {
  await page.goto("/");
  await selectTile(page, "D4");
  await page.getByRole("button", { name: /Walk here/ }).click();
  await fellTree(page);
  await page.getByRole("button", { name: /Pick up logs/ }).click();
  // A five-minute walk, felling, limbing and bucking, and a pick-up.
  await expect(page.locator("#clock")).toHaveText("8h 08m");
  const splitOne = page.getByRole("button", { name: "Split 1 log → 2 firewood · 4 min" });
  const splitPair = page.getByRole("button", { name: "Split 2 logs → 4 firewood · 8 min" });
  await expect(splitOne).toBeEnabled();
  await expect(splitPair).toBeEnabled();
  await splitOne.click();
  // The carried log is split first.
  await expect(page.locator("#load")).toHaveText("Empty (0/2)");
  await expect(page.locator("#inspect")).toContainText("1 log, 2 firewood");
  await expect(page.locator("#clock")).toHaveText("8h 04m");
  await expect(splitPair).toBeDisabled();
  await splitOne.click();
  await expect(page.locator("#inspect")).toContainText("On the ground · 4 firewood");
  await expect(page.locator("#clock")).toHaveText("8h 00m");
  await action(page, /^Pick up firewood/);
  await expect(page.locator("#load")).toContainText("2 firewood (2/2)");
  await expect(page.locator("#inspect")).toContainText("On the ground · 2 firewood");
  await page.keyboard.press("ArrowRight");
  await page.getByRole("button", { name: /Set down load/ }).click();
  await expect(page.locator("#inspect")).toContainText("On the ground · 2 firewood");
  await expect(page.locator("#load")).toContainText("Empty");
});
