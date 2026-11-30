import { expect, test } from "@playwright/test";
import { action, fellTree, reserveOpen, selectTile, walkTo } from "./controls";

test("action buttons show a verb, a minutes chip and detail while keeping their full names", async ({
  page,
}) => {
  await page.goto("/?build=cabin");
  await selectTile(page, "D4");
  const walk = page.getByRole("button", { name: /^Walk here/ });
  await expect(walk).toHaveAccessibleName(/^Walk here · \d+ min$/);
  await expect(walk.locator(".action-verb")).toHaveText("Walk here");
  await expect(walk.locator(".action-chip")).toBeVisible();
  await expect(walk.locator(".action-chip")).toHaveText(/^\d+ min$/);

  await reserveOpen(page);
  await walkTo(page, "D4");
  await fellTree(page);
  const haul = page.getByRole("button", { name: /^Repeat haul · logs to the cabin/ });
  await expect(haul).toHaveAccessibleName(
    /^Repeat haul · logs to the cabin · (\d+) min first load, \d+ min per repeat$/,
  );
  const name = (await haul.getAttribute("aria-label")) ?? "";
  const first = /· (\d+) min first load/.exec(name)?.[1];
  await expect(haul.locator(".action-verb")).toHaveText("Repeat haul · logs → cabin");
  await expect(haul.locator(".action-chip")).toHaveText(`${first} min`);
  await expect(haul.locator(".action-detail")).toBeVisible();
  await expect(haul.locator(".action-detail")).toHaveText(
    /^\d+ min first load, \d+ min per repeat$/,
  );
  await expect(haul.locator(".action-reason")).toHaveCount(0);
});

test("a disabled action says why without changing its accessible name", async ({ page }) => {
  await page.goto("/?build=cabin");
  await reserveOpen(page);
  await walkTo(page, "K4");
  const build = page.getByRole("button", { name: /^Set footings and sills/ });
  await expect(build).toBeDisabled();
  await expect(build).toHaveAccessibleName(/^Set footings and sills · Finish · \d+ min$/);
  await expect(build.locator(".action-reason")).toBeVisible();
  await expect(build.locator(".action-reason")).toHaveText(
    "Deliver 1 more log and 1 more stone first",
  );
  await expect(build).toHaveAccessibleDescription("Deliver 1 more log and 1 more stone first");
});

test("an action longer than the remaining daylight shows the shortfall", async ({ page }) => {
  await page.goto("/?scenario=harvest&rules=quick");
  await action(page, /^Save spring day/);
  await page.evaluate(() => {
    const key = "the-cabin.first-harvest";
    const save = JSON.parse(localStorage.getItem(key) ?? "{}");
    save.daylight = 3;
    localStorage.setItem(key, JSON.stringify(save));
  });
  await page.reload();
  await expect(page.locator("#clock")).toHaveText("0h 03m");
  await selectTile(page, "A1");
  const walk = page.getByRole("button", { name: /^Walk here/ });
  await expect(walk).toBeDisabled();
  await expect(walk).toHaveAccessibleName(/^Walk here · (\d+) min$/);
  const minutes = /(\d+) min$/.exec((await walk.getAttribute("aria-label")) ?? "")?.[1];
  const reason = `Needs ${minutes} min, 3 left`;
  await expect(walk.locator(".action-reason")).toHaveText(reason);
  await expect(walk).toHaveAccessibleDescription(reason);
  await expect(walk).toHaveAttribute("title", reason);
});
