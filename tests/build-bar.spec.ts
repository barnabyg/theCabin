import { expect, test, type Page } from "@playwright/test";
import { action, fellTree, walkTo } from "./controls";

const card = (page: Page, name: string) =>
  page.locator("#build-bar").getByRole("button", { name, exact: true });

test("the cabin card shows its recipe and counts what the pack holds", async ({ page }) => {
  await page.goto("/?build=cabin");
  await action(page, /^Build menu/);
  const bar = page.getByRole("group", { name: "Buildings" });
  await expect(bar).toBeVisible();
  // The `?build=cabin` test path of Making camp offers only the cabin.
  await expect(bar.getByRole("button")).toHaveCount(1);
  const cabin = card(page, "Cabin");
  await expect(cabin).toHaveAttribute("aria-pressed", "true");
  await expect(cabin).toContainText("Recipe · 4 logs, 2 stone");
  await expect(cabin).toContainText("In pack · logs 0/4 · stone 0/2");
  await expect(cabin).toHaveAccessibleDescription(
    "Recipe · 4 logs, 2 stone In pack · logs 0/4 · stone 0/2",
  );
  // The card shows a picture of the finished building, hidden from assistive technology.
  const picture = cabin.locator("canvas");
  await expect(picture).toHaveAttribute("data-drawn", "true");
  await expect(picture).toHaveAttribute("aria-hidden", "true");

  await page.keyboard.press("Escape");
  await expect(bar).toBeHidden();
  await walkTo(page, "D4");
  await fellTree(page);
  await action(page, /^Pick up logs/);
  await action(page, /^Build menu/);
  await expect(cabin).toContainText("In pack · logs 1/4 · stone 0/2");
});

test("choosing a card enters placement and choosing it again leaves", async ({ page }) => {
  await page.goto("/?scenario=harvest&rules=quick");
  await action(page, /^Build menu/);
  const bar = page.getByRole("group", { name: "Buildings" });
  for (const kind of ["Cabin", "Garden", "Well", "Pantry"])
    await expect(card(page, kind)).toBeVisible();
  await expect(card(page, "Covered woodpile")).toHaveCount(0);
  await expect(card(page, "Well")).toContainText("Recipe · 4 stone");
  await expect(card(page, "Pantry")).toContainText("In pack · logs 0/2");
  await expect(card(page, "Garden")).toContainText("In pack · No materials needed");

  await card(page, "Well").click();
  await expect(card(page, "Well")).toHaveAttribute("aria-pressed", "true");
  await expect(card(page, "Cabin")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("#plan-menu")).toHaveAttribute("data-origin", "G6");
  await expect(page.locator("#plan-menu")).toContainText("Well · 1 tile");
  await expect(page.locator("#placement-controls")).toBeVisible();

  await card(page, "Well").click();
  await expect(bar).toBeHidden();
  await expect(page.locator("#plan-menu")).toBeHidden();
  await expect(page.locator("#walk-controls")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Build menu/ })).toBeFocused();

  // The menu reopens on the last choice, and Esc leaves it.
  await action(page, /^Build menu/);
  await expect(card(page, "Well")).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(bar).toBeHidden();
  await expect(page.locator("#plan-menu")).toBeHidden();
});

test("the first winter adds the realistic covered woodpile card", async ({ page }) => {
  await page.goto("/?scenario=winter");
  await action(page, /^Build menu/);
  await expect(card(page, "Covered woodpile")).toContainText("Recipe · 3 logs · 8 h");
  await card(page, "Covered woodpile").click();
  await expect(page.locator("#plan-menu")).toContainText("Covered woodpile ·");
});

test("a card that cannot start says why", async ({ page }) => {
  await page.goto("/?scenario=harvest&rules=quick");
  await action(page, /^Save spring day/);
  await page.evaluate(() => {
    const key = "the-cabin.first-harvest";
    const save = JSON.parse(localStorage.getItem(key) ?? "{}");
    save.daylight = 3;
    localStorage.setItem(key, JSON.stringify(save));
  });
  await page.reload();
  await action(page, /^Build menu/);
  const garden = card(page, "Garden");
  await expect(garden).toBeDisabled();
  await expect(garden).toContainText("Needs 6 min, 3 left");
  await expect(garden).toHaveAccessibleDescription(/Needs 6 min, 3 left$/);
  await expect(card(page, "Well")).toBeEnabled();
});

test("market day has no building cards", async ({ page }) => {
  await page.goto("/?scenario=market");
  await expect(page.getByRole("button", { name: /^Build menu/ })).toBeHidden();
  await expect(page.locator("#build-bar")).toBeHidden();
});
