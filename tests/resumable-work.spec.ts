import { expect, type Page, test } from "@playwright/test";
import { action, cabinRecord, standAt, startFromSave } from "./controls";

// A cabin at K4 with every material delivered, as a save records it. Saves made before
// resumable work have no `progress`, so this record leaves it out unless asked.
const withProgress = (stage: number, progress?: number) =>
  cabinRecord(stage, progress === undefined ? {} : { progress });

const label = (page: Page) => page.locator('.scene-labels .site-progress[data-site="K4"]');

test("stage work runs to dusk, keeps its hours overnight and through a save, then finishes", async ({
  page,
}) => {
  await startFromSave(
    page,
    "harvest",
    (home) => {
      standAt(home, "K4");
      Object.assign(home, { cabins: [withProgress(0)], daylight: 4 });
    },
    "/?scenario=harvest&rules=quick",
  );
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

for (const scenario of ["winter", "market"] as const)
  test(`a ${scenario} save keeps partial stage work`, async ({ page }) => {
    await startFromSave(page, scenario, (home) => {
      standAt(home, "K4");
      home.cabins = [withProgress(1, 5)];
    });
    await expect(label(page)).toHaveAttribute("data-text", "Stage 2/5 · 0:05/0:12 h");
    await action(page, /^Raise wall posts · Finish · 7 min$/);
    await expect(page.locator("#inspect")).toContainText("Wall posts raised");
    await expect(label(page)).toHaveAttribute("data-text", "Stage 3/5 · 0:00/0:10 h");
  });

test("a save whose partial work would finish its stage is refused", async ({ page }) => {
  await startFromSave(
    page,
    "harvest",
    (home) => {
      home.cabins = [withProgress(0, 10)];
    },
    "/?scenario=harvest&rules=quick",
  );
  await expect(page.locator("#night")).toContainText("Your spring save could not be opened");
});
