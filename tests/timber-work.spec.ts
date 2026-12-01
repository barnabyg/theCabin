import { expect, type Page, test } from "@playwright/test";
import {
  openLegacyHarvest,
  action,
  fellTree,
  type Home,
  plotAt,
  pointDoorAt,
  rewriteSave,
  selectTile,
  standAt,
  walkTo,
} from "./controls";

/** Rewrite the saved First harvest day and reload into it. */
const editSave = (page: Page, edit: (save: Home) => void) => rewriteSave(page, "harvest", edit);

test("bucking until dusk saves the work and yields both logs after the remaining minutes", async ({
  page,
}) => {
  await openLegacyHarvest(page);
  await editSave(page, (save) => {
    plotAt(save, "D4").timber = "Felled";
    standAt(save, "D4");
    save.daylight = 40;
  });
  const buck = page.getByRole("button", { name: /limb and buck/i });
  await expect(buck).toHaveCount(1);
  await expect(buck).toHaveAccessibleName("Limb and buck until dusk · 40 min");
  await buck.click();
  await expect(page.locator("#calendar")).toContainText("Day 2");
  await action(page, /^Save spring day/);
  await page.reload();
  await selectTile(page, "D4");
  const notes = page.locator("#inspect");
  await expect(notes).toContainText("0:40/1:30 h worked");
  await expect(notes).not.toContainText("On the ground · 2 logs");
  await expect(buck).toHaveAccessibleName("Limb and buck 2 logs · 50 min");
  await buck.click();
  await expect(notes).toContainText("Stump");
  await expect(notes).toContainText("On the ground · 2 logs");
  await expect(buck).toHaveCount(0);
});

test("clearing a stump takes five hours, split across days and through a save", async ({
  page,
}) => {
  await openLegacyHarvest(page, "/?scenario=harvest&rules=quick");
  await editSave(page, (save) => {
    plotAt(save, "D4").timber = "Stump";
    standAt(save, "D4");
    save.daylight = 100;
  });
  await expect(
    page.getByRole("button", { name: "Clear stump with spade · Work 1 h · 60 min", exact: true }),
  ).toBeVisible();
  await action(page, /^Clear stump with spade · Work until dusk · 100 min$/);
  await expect(page.locator("#calendar")).toContainText("Day 2");
  await selectTile(page, "D4");
  await expect(page.locator("#inspect")).toContainText("Stump");
  await expect(page.locator("#inspect")).toContainText(
    "Clear stump with spade · 1:40/5:00 h worked",
  );
  await action(page, /^Save spring day/);
  await page.reload();
  await selectTile(page, "D4");
  await expect(page.locator("#inspect")).toContainText(
    "Clear stump with spade · 1:40/5:00 h worked",
  );
  await action(page, /^Clear stump with spade · Finish · 200 min$/);
  await expect(page.locator("#inspect")).toContainText("Grassland");
  await expect(page.locator("#inspect")).not.toContainText("worked");
});

test("a save whose timber work would already be done is refused", async ({ page }) => {
  await openLegacyHarvest(page, "/?scenario=harvest&rules=quick");
  await editSave(page, (save) => {
    Object.assign(plotAt(save, "D4"), { timber: "Stump", worked: 300 });
  });
  await expect(page.locator("#night")).toContainText("Your spring save could not be opened");
});

test("a cabin may stand beside a stump but not on it", async ({ page }) => {
  await page.goto("/?build=cabin");
  await walkTo(page, "J2");
  await fellTree(page);
  await action(page, /^Build menu/);
  const menu = page.locator("#plan-menu");
  // A door at K3 puts the footprint over the stump at J2.
  await pointDoorAt(page, "K3");
  await expect(menu).toHaveAttribute("data-origin", "J2");
  await expect(menu).toHaveAttribute("data-blocked", /J2 · Stump/);
  await expect(page.getByRole("button", { name: /^Reserve footprint/ })).toBeDisabled();
  await expect(page.getByRole("button", { name: /^Reserve and clear/ })).toBeVisible();
  // One tile east, the stump stands beside the footprint.
  await pointDoorAt(page, "L3");
  await expect(menu).toHaveAttribute("data-origin", "K2");
  await expect(menu).toContainText("Footprint clear");
  await action(page, /^Reserve footprint/);
  await expect(page.getByText("Blueprint", { exact: true })).toBeVisible();
});

test("an outbuilding may stand beside a stump but not on it", async ({ page }) => {
  await openLegacyHarvest(page, "/?scenario=harvest&rules=quick");
  await walkTo(page, "C4");
  await fellTree(page);
  await action(page, /^Build menu/);
  await action(page, /^Pantry$/);
  await pointDoorAt(page, "C4");
  await expect(page.locator("#plan-menu")).toHaveAttribute("data-blocked", /C4 · Stump/);
  await expect(page.getByRole("button", { name: /^Reserve pantry/ })).toBeDisabled();
  await pointDoorAt(page, "C5");
  await expect(page.locator("#plan-menu")).toContainText("Footprint clear");
  await expect(page.getByRole("button", { name: /^Reserve pantry/ })).toBeEnabled();
});
