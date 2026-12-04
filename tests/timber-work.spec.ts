import { expect, type Page, test } from "@playwright/test";
import {
  action,
  fellTree,
  type Home,
  plotAt,
  pointDoorAt,
  rewriteHomestead,
  selectTile,
  standAt,
  walkTo,
} from "./controls";

/** Rewrite the saved First winter day and reload into it. */
const editSave = (page: Page, edit: (save: Home) => void) => rewriteHomestead(page, edit);

test("bucking until dusk saves the work and yields both logs after the remaining minutes", async ({
  page,
}) => {
  await page.goto("/");
  await editSave(page, (save) => {
    plotAt(save, "I9").timber = "Felled";
    standAt(save, "I9");
    save.tent = { pitched: { x: 3, y: 4 }, campfire: { fuel: 1, lit: true } };
    save.daylight = 42;
  });
  const buck = page.getByRole("button", { name: /limb and buck/i });
  await expect(buck).toHaveCount(1);
  await expect(buck).toHaveAccessibleName("Limb and buck until dusk · 40 min");
  await buck.click();
  await action(page, /^Rest until tomorrow/);
  await expect(page.locator("#calendar")).toContainText("Day 2");
  await action(page, /^Save First winter/);
  await page.reload();
  await selectTile(page, "I9");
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
  await page.goto("/?rules=quick");
  await editSave(page, (save) => {
    plotAt(save, "I9").timber = "Stump";
    standAt(save, "I9");
    save.tent = { pitched: { x: 3, y: 4 }, campfire: { fuel: 1, lit: true } };
    save.daylight = 102;
  });
  await expect(
    page.getByRole("button", { name: "Clear stump with spade · Work 1 h · 60 min", exact: true }),
  ).toBeVisible();
  await action(page, /^Clear stump with spade · Work until dusk · 100 min$/);
  await action(page, /^Rest until tomorrow/);
  await expect(page.locator("#calendar")).toContainText("Day 2");
  await selectTile(page, "I9");
  await expect(page.locator("#inspect")).toContainText("Stump");
  await expect(page.locator("#inspect")).toContainText(
    "Clear stump with spade · 1:40/5:00 h worked",
  );
  await action(page, /^Save First winter/);
  await page.reload();
  await selectTile(page, "I9");
  await expect(page.locator("#inspect")).toContainText(
    "Clear stump with spade · 1:40/5:00 h worked",
  );
  await action(page, /^Clear stump with spade · Finish · 200 min$/);
  await expect(page.locator("#inspect")).toContainText("Grassland");
  await expect(page.locator("#inspect")).not.toContainText("worked");
});

test("a save whose timber work would already be done is refused", async ({ page }) => {
  await page.goto("/?rules=quick");
  await editSave(page, (save) => {
    Object.assign(plotAt(save, "I9"), { timber: "Stump", worked: 300 });
  });
  await expect(page.locator("#night")).toContainText("This campaign save could not be opened");
});

test("a cabin may stand beside a stump but not on it", async ({ page }) => {
  await page.goto("/?rules=quick");
  await walkTo(page, "O7");
  await fellTree(page);
  await action(page, /^Build menu/);
  const menu = page.locator("#plan-menu");
  // A door at P8 puts the footprint over the stump at O7.
  await pointDoorAt(page, "P8");
  await expect(menu).toHaveAttribute("data-origin", "O7");
  await expect(menu).toHaveAttribute("data-blocked", /O7 · Stump/);
  await expect(page.getByRole("button", { name: /^Reserve footprint/ })).toBeDisabled();
  await expect(page.getByRole("button", { name: /^Reserve and clear/ })).toBeVisible();
  // One tile east, the stump stands beside the footprint.
  await pointDoorAt(page, "Q8");
  await expect(menu).toHaveAttribute("data-origin", "P7");
  await expect(menu).toContainText("Footprint clear");
  await action(page, /^Reserve footprint/);
  await expect(page.getByText("Blueprint", { exact: true })).toBeVisible();
});

test("an outbuilding may stand beside a stump but not on it", async ({ page }) => {
  await page.goto("/?rules=quick");
  await walkTo(page, "H9");
  await fellTree(page);
  await action(page, /^Build menu/);
  await action(page, /^Pantry$/);
  await pointDoorAt(page, "H9");
  await expect(page.locator("#plan-menu")).toHaveAttribute("data-blocked", /H9 · Stump/);
  await expect(page.getByRole("button", { name: /^Reserve pantry/ })).toBeDisabled();
  await pointDoorAt(page, "H10");
  await expect(page.locator("#plan-menu")).toContainText("Footprint clear");
  await expect(page.getByRole("button", { name: /^Reserve pantry/ })).toBeEnabled();
});
