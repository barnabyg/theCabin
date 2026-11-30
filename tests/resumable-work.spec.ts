import { expect, type Page, test } from "@playwright/test";
import { action } from "./controls";

// A cabin at K4 with every material delivered, as a save records it. Saves made before
// resumable work have no `progress`, so this record leaves it out unless asked.
const k4 = { x: 10, y: 3 };
const cabinRecord = (stage: number, progress?: number) => ({
  origin: k4,
  facing: "south",
  delivered: { logs: 4, stone: 2 },
  stage,
  ...(progress === undefined ? {} : { progress }),
  hearth: { fuel: 0, lit: false },
});

/** Rewrite a stored save's homestead and reload into it. */
async function editSave(
  page: Page,
  key: string,
  homestead: (save: Record<string, unknown>) => Record<string, unknown>,
  edit: Record<string, unknown>,
) {
  const saved = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), key)) ?? "{}");
  Object.assign(homestead(saved), edit);
  await page.evaluate(([k, value]) => localStorage.setItem(k, value), [key, JSON.stringify(saved)]);
}

const label = (page: Page) => page.locator('.scene-labels .site-progress[data-site="K4"]');

test("stage work runs to dusk, keeps its hours overnight and through a save, then finishes", async ({
  page,
}) => {
  await page.goto("/?scenario=harvest&rules=quick");
  await action(page, /^Save spring day/);
  await editSave(page, "the-cabin.first-harvest", (save) => save, {
    cabins: [cabinRecord(0)],
    position: k4,
    selected: k4,
    daylight: 4,
  });
  await page.reload();
  await expect(label(page)).toHaveAttribute("data-text", "Stage 1/5 · 0:00/0:10 h");
  await expect(page.locator("#cabin-stage")).toHaveText("Cabin · Stage 1 of 5 · 0:00/0:10 h");
  // The whole stage no longer fits before dusk, so only working until dusk is open.
  const finish = page.getByRole("button", { name: /^Set footings and sills · Finish/ });
  await expect(finish).toBeDisabled();
  await expect(finish).toHaveAccessibleName("Set footings and sills · Finish · 10 min");
  await expect(
    page.getByRole("button", {
      name: "Set footings and sills · Work until dusk · 4 min",
      exact: true,
    }),
  ).toBeEnabled();
  const next = page.locator("#cabin-next");
  await expect(next).toHaveAccessibleName(
    "Next step · Set footings and sills · Work until dusk · 4 min",
  );
  await next.click();

  // Dusk ends the day, and the four minutes stay with the stage.
  await expect(page.locator("#calendar")).toContainText("Day 2");
  await expect(label(page)).toHaveAttribute("data-text", "Stage 1/5 · 0:04/0:10 h");
  await expect(page.locator("#inspect")).toContainText("Blueprint");
  await expect(page.locator("#inspect")).toContainText(
    "Set footings and sills · 0:04/0:10 h worked",
  );
  await action(page, /^Save spring day/);
  await page.reload();
  await expect(label(page)).toHaveAttribute("data-text", "Stage 1/5 · 0:04/0:10 h");
  await expect(page.getByRole("button", { name: /^Set footings and sills/ })).toHaveCount(1);
  await action(page, /^Set footings and sills · Finish · 6 min$/);
  await expect(page.locator("#inspect")).toContainText("Sills set");
  await expect(label(page)).toHaveAttribute("data-text", "Stage 2/5 · 0:00/0:12 h");
  await expect(page.locator("#inspect")).not.toContainText("worked");
});

for (const { scenario, key, save, homestead } of [
  {
    scenario: "winter",
    key: "the-cabin.first-winter",
    save: /^Save First winter/,
    homestead: (data: Record<string, unknown>) =>
      (data.market as { homestead: Record<string, unknown> }).homestead,
  },
  {
    scenario: "market",
    key: "the-cabin.market-day",
    save: /^Save market day/,
    homestead: (data: Record<string, unknown>) => data.homestead as Record<string, unknown>,
  },
])
  test(`a ${scenario} save keeps partial stage work`, async ({ page }) => {
    await page.goto(`/?scenario=${scenario}`);
    await action(page, save);
    await editSave(page, key, homestead, {
      cabins: [cabinRecord(1, 5)],
      position: k4,
      selected: k4,
    });
    await page.reload();
    await expect(label(page)).toHaveAttribute("data-text", "Stage 2/5 · 0:05/0:12 h");
    await action(page, /^Raise wall posts · Finish · 7 min$/);
    await expect(page.locator("#inspect")).toContainText("Wall posts raised");
    await expect(label(page)).toHaveAttribute("data-text", "Stage 3/5 · 0:00/0:10 h");
  });

test("a save whose partial work would finish its stage is refused", async ({ page }) => {
  await page.goto("/?scenario=harvest&rules=quick");
  await action(page, /^Save spring day/);
  await editSave(page, "the-cabin.first-harvest", (save) => save, {
    cabins: [cabinRecord(0, 10)],
  });
  await page.reload();
  await expect(page.locator("#night")).toContainText("Your spring save could not be opened");
});
