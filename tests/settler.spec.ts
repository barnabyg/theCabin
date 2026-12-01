import { expect, test } from "@playwright/test";
import { selectTile } from "./controls";

test("fell timber and drag a log, alone in the pack, to another tile", async ({ page }) => {
  await page.goto("/?scenario=camp");
  await expect(page.getByRole("heading", { name: "Making camp" })).toBeVisible();
  await expect(page.locator("#terrain canvas")).toBeVisible();
  await selectTile(page, "D4");
  await page.getByRole("button", { name: /Walk here/ }).click();
  await page.getByRole("button", { name: /Fell tree/ }).click();
  // The felled tree lies on its tile until it is limbed and bucked into two logs.
  await expect(page.locator("#inspect")).toContainText("Felled tree");
  await expect(page.getByRole("button", { name: /Pick up logs/ })).toHaveCount(0);
  await page.getByRole("button", { name: /^Limb and buck · 2 logs · Finish/ }).click();
  await expect(page.locator("#inspect")).toContainText("Stump");
  await expect(page.locator("#inspect")).toContainText("2 logs");
  await expect(page.locator("#inspect")).toContainText("1 min per step");
  await page.getByRole("button", { name: /Pick up logs/ }).click();
  // A log fills the pack on its own and is dragged at three minutes a tile.
  await expect(page.locator("#load")).toHaveText("1 log (1/1)");
  await expect(page.locator("#inspect")).toContainText("1 log");
  await expect(page.locator("#inspect")).toContainText("3 min per step");
  await expect(page.getByRole("button", { name: /^Pick up logs/ })).toBeDisabled();
  await page.keyboard.press("ArrowRight");
  await selectTile(page, "E4");
  await page.getByRole("button", { name: /Set down load/ }).click();
  await expect(page.locator("#load")).toContainText("Empty");
  await expect(page.locator("#inspect")).toContainText("1 log");
});
