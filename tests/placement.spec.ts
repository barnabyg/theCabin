import { expect, test } from "@playwright/test";
import {
  action,
  chooseBuilding,
  clickTile,
  frameClearing,
  ghost,
  hoverTile,
  plotAt,
  pointDoorAt,
  reserveOpen,
  rewriteHomestead,
  selectTile,
  tile,
  walkTo,
} from "./controls";

test("the cabin outline follows the pointer and one click reserves its footprint", async ({
  page,
}) => {
  await page.goto("/?rules=quick");
  await action(page, /^Build menu/);
  const menu = page.locator("#plan-menu");
  await selectTile(page, "I9");
  await expect(menu).toHaveAttribute("data-blocked", /I9 · Tree/);
  // The pointer holds the middle of the front row, so Q10 places the cabin at P9.
  await hoverTile(page, "Q10");
  await expect(menu).toHaveAttribute("data-origin", "P9");
  await expect.poll(() => ghost(page)).toBe("P9 Cabin south allowed");
  await hoverTile(page, "N10");
  await expect(menu).toHaveAttribute("data-origin", "M9");
  await expect.poll(() => ghost(page)).toBe("M9 Cabin south allowed");
  await hoverTile(page, "Q10");
  await expect.poll(() => ghost(page)).toBe("P9 Cabin south allowed");
  await clickTile(page, "Q10");
  await expect(menu).toBeHidden();
  expect(await ghost(page)).toBe("");
  await expect(page.locator("#inspect")).toContainText("Blueprint");
  await expect(page.locator("#clock")).toHaveText("11h 08m");
});

test("escape cancels a preview and keyboard placement uses the focused tile", async ({ page }) => {
  await page.goto("/?rules=quick");
  await action(page, /^Build menu/);
  await chooseBuilding(page, "Pantry");
  await hoverTile(page, "M11");
  await page.keyboard.press("Escape");
  await selectTile(page, "M11");
  await expect(page.locator("#inspect")).not.toContainText("Blueprint");
  await action(page, /^Build menu/);
  await chooseBuilding(page, "Well");
  await page.getByRole("button", { name: "M11", exact: true }).focus();
  await expect(page.locator("#plan-menu")).toHaveAttribute("data-origin", "M11");
  await expect(page.locator("#plan-menu")).toContainText("Well · 1 tile");
  await page.keyboard.press("Enter");
  await expect(page.locator("#inspect")).toContainText("Well · Blueprint");
});
test("reserve open ground immediately and reject an overlapping plan", async ({ page }) => {
  await page.goto("/?rules=quick");
  await reserveOpen(page);
  await expect(page.getByText("Blueprint", { exact: true })).toBeVisible();
  await action(page, /^Build menu/);
  await pointDoorAt(page, "Q10");
  await expect(page.locator("#plan-menu")).toHaveAttribute(
    "data-blocked",
    /P9 · Reserved blueprint/,
  );
  await expect(page.getByRole("button", { name: /Reserve footprint/ })).toBeDisabled();
  await expect(page.locator("#clock")).toHaveText("11h 08m");
});
test("keep the wooded footprint while clearing the tree, stump and stone", async ({ page }) => {
  await page.goto("/?rules=quick");
  await action(page, /^Build menu/);
  await pointDoorAt(page, "J10");
  const menu = page.locator("#plan-menu");
  await expect(menu).toHaveAttribute("data-blocked", /I9 · Tree/);
  await expect(menu).toHaveAttribute("data-blocked", /J10 · Raw rock/);
  await expect(page.getByRole("button", { name: /Reserve footprint/ })).toBeDisabled();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("#clock")).toHaveText("11h 08m");
  await action(page, /^Return to clearing/);
  await walkTo(page, "I9");
  await action(page, /^Fell tree/);
  // The felled tree lies on its tile until it is limbed and bucked, and blocks the footprint.
  await action(page, /^Build menu/);
  await expect(menu).toHaveAttribute("data-blocked", /I9 · Felled tree/);
  await action(page, /^Return to clearing/);
  await action(page, /^Limb and buck 2 logs · 90 min/);
  await action(page, /^Build menu/);
  await expect(menu).toHaveAttribute("data-blocked", /I9 · Stump/);
  await action(page, /^Return to clearing/);
  await action(page, /^Clear stump with spade · Finish · 300 min/);
  await walkTo(page, "J10");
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
  await page.goto("/?rules=quick");
  await action(page, /^Build menu/);
  await frameClearing(page);
  const menu = page.locator("#plan-menu");
  for (const [pointer, origin] of [
    ["F6", "E5"],
    ["U6", "T5"],
    ["F12", "E11"],
    ["U12", "T11"],
    ["M6", "L5"],
    ["M12", "L11"],
  ]) {
    await hoverTile(page, pointer);
    await expect(menu).toHaveAttribute("data-origin", origin);
    await expect(menu).not.toContainText("Outside buildable land");
  }
});

test("the pointer tooltip names the first obstruction or invites placement", async ({ page }) => {
  await page.goto("/?rules=quick");
  await action(page, /^Build menu/);
  const tip = page.locator("#plan-tip");
  await hoverTile(page, "J10");
  await expect(tip).toBeVisible();
  await expect(tip).toHaveAttribute("data-blocked", /I9 · Tree|J10 · Raw rock/);
  await expect(tip).toHaveClass(/blocked/);
  await hoverTile(page, "Q10");
  await expect(tip).toContainText("Click to place");
  await clickTile(page, "Q10");
  await expect(tip).toBeHidden();
});

test("the gravel bar blocks a cabin while its loose stone remains", async ({ page }) => {
  await page.goto("/?rules=quick");
  await action(page, /^Build menu/);
  await frameClearing(page);
  const menu = page.locator("#plan-menu");
  const tip = page.locator("#plan-tip");
  // A south door at R12 puts the cabin at Q11, its back row on the gravel bar at Q12–S12.
  await hoverTile(page, "R12");
  await expect(menu).toHaveAttribute("data-origin", "Q11");
  await expect(menu).toHaveAttribute("data-blocked", /Q12 · Gravel bar/);
  await expect(menu).toContainText("Blocked · 3 × Gravel bar");
  await expect(tip).toContainText("Blocked · 3 × Gravel bar");
  await expect(tip).toHaveClass(/blocked/);
  await expect(tile(page, "R12")).toHaveAccessibleDescription("Gravel bar blocks this footprint");
  await expect.poll(() => ghost(page)).toBe("Q11 Cabin south blocked");
  await expect(page.getByRole("button", { name: "Reserve footprint" })).toBeDisabled();
});

test("a gathered-out gravel tile can be built on", async ({ page }) => {
  await page.goto("/?rules=quick");
  await action(page, /^Build menu/);
  await chooseBuilding(page, "Well");
  await pointDoorAt(page, "Q12");
  const menu = page.locator("#plan-menu");
  await expect(menu).toHaveAttribute("data-blocked", "Q12 · Gravel bar");
  await expect(page.getByRole("button", { name: "Reserve well" })).toBeDisabled();
  // Leave Q12 with one stone to gather, through the save.
  await page.keyboard.press("Escape");
  await rewriteHomestead(page, (save) => {
    plotAt(save, "Q12").looseStone = 1;
  });
  await walkTo(page, "Q12");
  await action(page, /^Gather river stone · 1 of 1/);
  await action(page, /^Pick up stone/);
  await action(page, /^Build menu/);
  await chooseBuilding(page, "Well");
  await pointDoorAt(page, "Q12");
  await expect(menu).toContainText("Footprint clear");
  await action(page, /^Reserve well/);
  await expect(page.locator("#inspect")).toContainText("Well · Blueprint");
});
