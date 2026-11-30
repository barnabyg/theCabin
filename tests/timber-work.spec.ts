import { expect, type Page, test } from "@playwright/test";
import { action, fellTree, pointDoorAt, selectTile, walkTo } from "./controls";

const key = "the-cabin.first-harvest";
const d4 = 3 * 16 + 3;

interface Save {
  plots: { timber: string | null; worked?: number }[];
  position: { x: number; y: number };
  selected: { x: number; y: number };
  daylight: number;
}

/** Rewrite the saved First harvest day and reload into it. */
async function editSave(page: Page, edit: (save: Save) => void) {
  await action(page, /^Save spring day/);
  const saved = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), key)) ?? "{}");
  edit(saved);
  await page.evaluate(([k, value]) => localStorage.setItem(k, value), [key, JSON.stringify(saved)]);
  await page.reload();
}

test("clearing a stump takes five hours, split across days and through a save", async ({
  page,
}) => {
  await page.goto("/?scenario=harvest&rules=quick");
  await editSave(page, (save) => {
    save.plots[d4].timber = "Stump";
    save.position = save.selected = { x: 3, y: 3 };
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
  await page.goto("/?scenario=harvest&rules=quick");
  await editSave(page, (save) => {
    save.plots[d4].timber = "Stump";
    save.plots[d4].worked = 300;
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
  await page.goto("/?scenario=harvest&rules=quick");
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
