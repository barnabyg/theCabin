import { expect, test } from "@playwright/test";
import { action, chooseBuilding, selectTile, walkTo } from "./controls";

test("old harvest bookmarks open First winter", async ({ page }) => {
  await page.goto("/?scenario=harvest");
  await expect(page.locator("h1")).toHaveText("First winter");
  await expect(page.locator("#build")).toBeVisible();
});

test("resume the campaign with carried stone and a well blueprint", async ({ page }) => {
  await page.goto("/");
  await action(page, /^Build menu/);
  await chooseBuilding(page, "Well");
  await selectTile(page, "M11");
  await walkTo(page, "K8");
  await action(page, /^Work rock/);
  await action(page, /^Pick up stone/);
  await action(page, /^Save First winter/);
  await page.reload();
  await expect(page.locator("#load")).toContainText("2 stone");
  await walkTo(page, "M11");
  await action(page, /^Deliver to well/);
  await expect(page.locator("#inspect")).toContainText("2 stone");
});
