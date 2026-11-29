import { expect, test } from "@playwright/test";
import { selectTile } from "./controls";

test("fell timber and carry a conserved load to another tile", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("One cold night", { exact: true })).toBeVisible();
  await expect(page.locator("#terrain canvas")).toBeVisible();
  await selectTile(page, "D4");
  await page.getByRole("button", { name: /Walk here/ }).click();
  await page.getByRole("button", { name: /Fell tree/ }).click();
  await expect(page.locator("#inspect")).toContainText("Stump");
  await expect(page.locator("#inspect")).toContainText("4 logs");
  await page.getByRole("button", { name: /Pick up logs/ }).click();
  await expect(page.locator("#load")).toContainText("2 logs");
  await expect(page.locator("#inspect")).toContainText("2 logs");
  await page.keyboard.press("ArrowRight");
  await selectTile(page, "E4");
  await page.getByRole("button", { name: /Set down load/ }).click();
  await expect(page.locator("#load")).toContainText("Empty");
  await expect(page.locator("#inspect")).toContainText("2 logs");
});
