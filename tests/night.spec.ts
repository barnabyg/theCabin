import { expect, test, type Page } from "@playwright/test";
import {
  finishDeliveredCabin,
  action,
  fellTree,
  selectTile,
  walkTo,
  pointDoorAt,
} from "./controls";

// A lone settler's day is short for a cabin: felling and bucking a tree takes over two hours.
// So the cabin stands at K2, among the trees at J2, N2 and M1, with its door at L3.
async function furnish(page: Page) {
  await page.goto("/");
  await action(page, /^Build menu/);
  await pointDoorAt(page, "L3");
  await action(page, /^Reserve footprint/);
  // Each tree gives two logs, each dragged on its own to the nearest cabin tile.
  for (const [tree, site] of [
    ["J2", "K2"],
    ["N2", "M2"],
  ]) {
    await walkTo(page, tree);
    await fellTree(page);
    for (let log = 0; log < 2; log++) {
      await walkTo(page, tree);
      await action(page, /^Pick up logs/);
      await selectTile(page, site);
      await expect(page.getByRole("button", { name: /Walk here/ })).toHaveText("Walk here · 3 min");
      await walkTo(page, site);
      await action(page, /^Deliver materials/);
    }
  }
  await walkTo(page, "F3");
  await action(page, /^Work rock with pickaxe/);
  await action(page, /^Pick up stone/);
  await walkTo(page, "K3");
  await action(page, /^Deliver materials/);
  await finishDeliveredCabin(page);
  await expect(page.locator("#inspect")).toContainText("Stone hearth ready");
}
async function restart(page: Page) {
  await action(page, /Start again/);
  await expect(page.locator("#clock")).toHaveText("10h 19m");
  await expect(page.locator("#load")).toContainText("Empty");
  await expect(page.getByText("4 coins", { exact: true })).toBeVisible();
  await selectTile(page, "J2");
  await expect(page.locator("#inspect")).toContainText("Tree");
  await selectTile(page, "F3");
  await expect(page.locator("#inspect")).toContainText("4 stone");
  await selectTile(page, "K2");
  await expect(page.locator("#inspect")).not.toContainText("Delivered");
}
test("survive until dawn in the cabin and restore the clearing", async ({ page }) => {
  await furnish(page);
  await walkTo(page, "M1");
  await fellTree(page);
  // One log splits into three pieces in an hour and three quarters. No more fits before dusk.
  await action(page, /^Split 1 log → 3 firewood · 105 min/);
  for (let trip = 0; trip < 2; trip++) {
    await walkTo(page, "M1");
    await action(page, /^Pick up firewood/);
    await walkTo(page, "M2");
    if (!trip) await expect(page.locator("#night")).toContainText("Short by 2 firewood");
    await action(page, /^Set down load/);
  }
  await expect(page.locator("#night")).toContainText("Short by 1 firewood");
  await action(page, /^Add firewood/);
  await action(page, /^Light hearth/);
  await action(page, /^Wait for nightfall/);
  await expect(page.locator("#night")).toContainText("Low fuel");
  await action(page, /^Add firewood/);
  await action(page, /^Keep watch/);
  await expect(page.locator("#night")).toContainText("Hearth · 1 firewood");
  await expect(page.locator("#night")).toContainText("−3 °C");
  await expect(page.locator("#night")).toContainText("Warmth · 3/3");
  await action(page, /^Add firewood/);
  // Three lit watches keep the settler warm enough to bear the cold fourth.
  for (let i = 0; i < 3; i++) await action(page, /^Keep watch/);
  await expect(page.getByRole("heading", { name: "Dawn at the cabin" })).toBeVisible();
  await restart(page);
});
test("retreat from a completed but cold cabin and restore daybreak", async ({ page }) => {
  await furnish(page);
  await action(page, /^Wait for nightfall/);
  await expect(page.locator("#night")).toContainText("Cold hearth");
  await action(page, /^Keep watch/);
  await expect(page.locator("#night")).toContainText("Warmth · 1/3");
  await action(page, /^Keep watch/);
  await expect(page.getByRole("heading", { name: "Retreat to town" })).toBeVisible();
  await expect(page.locator("#night")).toContainText("cold forced you to leave");
  await restart(page);
});
