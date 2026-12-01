import { expect, test } from "@playwright/test";
import {
  openLegacyHarvest,
  action,
  chooseBuilding,
  clickTile,
  frameClearing,
  ghost,
  hoverTile,
  plotAt,
  pointDoorAt,
  reserveOpen,
  rewriteSave,
  selectTile,
  tile,
  walkTo,
} from "./controls";

test("the cabin outline follows the pointer and one click reserves its footprint", async ({
  page,
}) => {
  await page.goto("/?build=cabin");
  await action(page, /^Build menu/);
  const menu = page.locator("#plan-menu");
  await selectTile(page, "D4");
  await expect(menu).toHaveAttribute("data-blocked", /D4 · Tree/);
  // The pointer holds the middle of the front row, so L5 places the cabin at K4.
  await hoverTile(page, "L5");
  await expect(menu).toHaveAttribute("data-origin", "K4");
  await expect.poll(() => ghost(page)).toBe("K4 Cabin south allowed");
  await hoverTile(page, "I5");
  await expect(menu).toHaveAttribute("data-origin", "H4");
  await expect.poll(() => ghost(page)).toBe("H4 Cabin south allowed");
  await hoverTile(page, "L5");
  await expect.poll(() => ghost(page)).toBe("K4 Cabin south allowed");
  await clickTile(page, "L5");
  await expect(menu).toBeHidden();
  expect(await ghost(page)).toBe("");
  await expect(page.locator("#inspect")).toContainText("Blueprint");
  await expect(page.locator("#clock")).toHaveText("10h 19m");
});

test("escape cancels a preview and keyboard placement uses the focused tile", async ({ page }) => {
  await openLegacyHarvest(page, "/?scenario=harvest&rules=quick");
  await action(page, /^Build menu/);
  await chooseBuilding(page, "Pantry");
  await hoverTile(page, "H6");
  await page.keyboard.press("Escape");
  await selectTile(page, "H6");
  await expect(page.locator("#inspect")).not.toContainText("Blueprint");
  await action(page, /^Build menu/);
  await chooseBuilding(page, "Well");
  await page.getByRole("button", { name: "H6", exact: true }).focus();
  await expect(page.locator("#plan-menu")).toHaveAttribute("data-origin", "H6");
  await expect(page.locator("#plan-menu")).toContainText("Well · 1 tile");
  await page.keyboard.press("Enter");
  await expect(page.locator("#inspect")).toContainText("Well · Blueprint");
});
test("reserve open ground immediately and reject an overlapping plan", async ({ page }) => {
  await page.goto("/?build=cabin");
  await reserveOpen(page);
  await expect(page.getByText("Blueprint", { exact: true })).toBeVisible();
  await action(page, /^Build menu/);
  await pointDoorAt(page, "L5");
  await expect(page.locator("#plan-menu")).toHaveAttribute(
    "data-blocked",
    /K4 · Reserved blueprint/,
  );
  await expect(page.getByRole("button", { name: /Reserve footprint/ })).toBeDisabled();
  await expect(page.locator("#clock")).toHaveText("10h 19m");
});
test("keep the wooded footprint while clearing the tree, stump and stone", async ({ page }) => {
  await page.goto("/?build=cabin");
  await action(page, /^Build menu/);
  await pointDoorAt(page, "E5");
  const menu = page.locator("#plan-menu");
  await expect(menu).toHaveAttribute("data-blocked", /D4 · Tree/);
  await expect(menu).toHaveAttribute("data-blocked", /E5 · Raw rock/);
  await expect(page.getByRole("button", { name: /Reserve footprint/ })).toBeDisabled();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#clock")).toHaveText("10h 19m");
  await action(page, /^Return to clearing/);
  await walkTo(page, "D4");
  await action(page, /^Fell tree/);
  // The felled tree lies on its tile until it is limbed and bucked, and blocks the footprint.
  await action(page, /^Build menu/);
  await expect(menu).toHaveAttribute("data-blocked", /D4 · Felled tree/);
  await action(page, /^Return to clearing/);
  await action(page, /^Limb and buck 2 logs · 90 min/);
  await action(page, /^Build menu/);
  await expect(menu).toHaveAttribute("data-blocked", /D4 · Stump/);
  await action(page, /^Return to clearing/);
  await action(page, /^Clear stump with spade · Finish · 300 min/);
  await walkTo(page, "E5");
  await expect(page.getByRole("button", { name: /^Pick up stone/ })).toHaveCount(0);
  await action(page, /^Work rock with pickaxe · 2 stone · 6 min/);
  await expect(page.locator("#inspect")).toContainText("On the ground · 2 stone");
  await expect(page.getByRole("button", { name: /^Work rock/ })).toHaveCount(0);
  await action(page, /^Pick up stone/);
  await action(page, /^Build menu/);
  await expect(menu).toContainText("Footprint clear");
  await action(page, /^Reserve footprint/);
  await expect(page.getByText("Blueprint", { exact: true })).toBeVisible();
});

test("the cabin footprint stays on buildable land at the river and across the edges of the clearing", async ({
  page,
}) => {
  await page.goto("/?build=cabin");
  await action(page, /^Build menu/);
  await frameClearing(page);
  const menu = page.locator("#plan-menu");
  for (const [pointer, origin] of [
    ["A1", "Forest E5"],
    ["P1", "Forest T5"],
    ["A7", "Forest E11"],
    ["P7", "O6"],
    ["H1", "Forest L5"],
    ["H7", "G6"],
  ]) {
    await hoverTile(page, pointer);
    await expect(menu).toHaveAttribute("data-origin", origin);
    await expect(menu).not.toContainText("Outside buildable land");
  }
});

test("the pointer tooltip names the first obstruction or invites placement", async ({ page }) => {
  await page.goto("/?build=cabin");
  await action(page, /^Build menu/);
  const tip = page.locator("#plan-tip");
  await hoverTile(page, "E5");
  await expect(tip).toBeVisible();
  await expect(tip).toHaveAttribute("data-blocked", /D4 · Tree|E5 · Raw rock/);
  await expect(tip).toHaveClass(/blocked/);
  await hoverTile(page, "L5");
  await expect(tip).toHaveText("Click to place");
  await clickTile(page, "L5");
  await expect(tip).toBeHidden();
});

test("the gravel bar blocks a cabin while its loose stone remains", async ({ page }) => {
  await page.goto("/?build=cabin");
  await action(page, /^Build menu/);
  await frameClearing(page);
  const menu = page.locator("#plan-menu");
  const tip = page.locator("#plan-tip");
  // A south door at M7 puts the cabin at L6, its back row on the gravel bar at L7–N7.
  await hoverTile(page, "M7");
  await expect(menu).toHaveAttribute("data-origin", "L6");
  await expect(menu).toHaveAttribute("data-blocked", /L7 · Gravel bar/);
  await expect(menu).toContainText("Blocked · 3 × Gravel bar");
  await expect(tip).toHaveText("Blocked · 3 × Gravel bar");
  await expect(tip).toHaveClass(/blocked/);
  await expect(tile(page, "M7")).toHaveAccessibleDescription("Gravel bar blocks this footprint");
  await expect.poll(() => ghost(page)).toBe("L6 Cabin south blocked");
  await expect(page.getByRole("button", { name: "Reserve footprint" })).toBeDisabled();
});

test("a gathered-out gravel tile can be built on", async ({ page }) => {
  await openLegacyHarvest(page, "/?scenario=harvest&rules=quick");
  await action(page, /^Build menu/);
  await chooseBuilding(page, "Well");
  await pointDoorAt(page, "L7");
  const menu = page.locator("#plan-menu");
  await expect(menu).toHaveAttribute("data-blocked", "L7 · Gravel bar");
  await expect(page.getByRole("button", { name: "Reserve well" })).toBeDisabled();
  // Leave L7 with one stone to gather, through the save.
  await page.keyboard.press("Escape");
  await rewriteSave(page, "harvest", (save) => {
    plotAt(save, "L7").looseStone = 1;
  });
  await walkTo(page, "L7");
  await action(page, /^Gather river stone · 1 of 1/);
  await action(page, /^Pick up stone/);
  await action(page, /^Build menu/);
  await chooseBuilding(page, "Well");
  await pointDoorAt(page, "L7");
  await expect(menu).toContainText("Footprint clear");
  await action(page, /^Reserve well/);
  await expect(page.locator("#inspect")).toContainText("Well · Blueprint");
});
