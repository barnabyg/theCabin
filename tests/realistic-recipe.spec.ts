import { expect, type Page, test } from "@playwright/test";
import {
  openLegacyHarvest,
  action,
  cabinRecord,
  cabinStages,
  cabinVertexCount,
  chooseBuilding,
  editStoredSave,
  type Home,
  hoverTile,
  objects,
  plotAt,
  readSave,
  reserveOpen,
  saves,
  selectTile,
  standAt,
  startFromSave,
  walkTo,
} from "./controls";

// The realistic rules, switched on with `?rules=realistic`: the cabin's five stages take about
// 267 h with 40 logs and 20 stone, and outbuildings take hours of resumable work.

const card = (page: Page, name: string) =>
  page.locator("#build-bar").getByRole("button", { name, exact: true });
const siteLabel = (page: Page, code: string) =>
  page.locator(`.scene-labels .site-progress[data-site="${code}"]`);

test("each of the first two hours visibly advances the cabin footings", async ({ page }) => {
  await startFromSave(page, "winter", (home) => {
    standAt(home, "K4");
    home.cabins = [cabinRecord(0, { rules: "realistic", delivered: { logs: 4, stone: 6 } })];
  });
  const foundation = async () => (await objects(page)).find((item) => item.startsWith("K4 cabin"));
  for (const hour of [1, 2]) {
    await action(page, /^Set footings and sills · Work 1 h/);
    await expect(siteLabel(page, "K4")).toHaveAttribute(
      "data-text",
      `Stage 1/5 · ${hour}:00/22:00 h`,
    );
    expect(await foundation()).toContain(`foundation pieces ${hour}`);
    await expect(page.locator("#cabin-instruction")).toContainText(`${22 - hour}:00 h`);
  }
  await action(page, saves.winter.button);
  await page.reload();
  expect(await foundation()).toContain("foundation pieces 2");
});

// Check each stage again when the wall courses, shingles, door or chimney are well underway.
for (const [stage, laterHours] of [
  [1, 24],
  [2, 45],
  [3, 68],
  [4, 15],
]) {
  test(`${cabinStages[stage]} adds visible geometry before completion and restores it on reload`, async ({
    page,
  }) => {
    await startFromSave(page, "winter", (home) => {
      standAt(home, "K4");
      home.cabins = [
        cabinRecord(stage, {
          facing: "east",
          rules: "realistic",
          delivered: { logs: 40, stone: 20 },
        }),
      ];
    });
    const before = await cabinVertexCount(page);
    const work = new RegExp(`^${cabinStages[stage]} · Work 1 h`);
    await action(page, work);
    const started = await cabinVertexCount(page);
    expect(started).toBeGreaterThan(before);
    await expect(page.locator("#cabin-stage")).toContainText(`Stage ${stage + 1} of 5 · 1:00/`);
    await action(page, saves.winter.button);
    await page.reload();
    expect(await cabinVertexCount(page)).toBe(started);
    // Look at the exterior, then return to the same cutaway.
    await walkTo(page, "J4");
    const outside = await cabinVertexCount(page);
    await walkTo(page, "K4");
    expect(await cabinVertexCount(page)).toBe(started);
    // Advance within this same stage and check both views again.
    await action(page, saves.winter.button);
    await editStoredSave(page, "winter", (save) => {
      save.market.homestead.cabins[0].progress = laterHours * 60;
    });
    await page.reload();
    expect(await cabinVertexCount(page)).toBeGreaterThan(started);
    await walkTo(page, "J4");
    expect(await cabinVertexCount(page)).toBeGreaterThan(outside);
  });
}

/** Save the spring day, rewrite the save and reload the page at `url`. */
async function editSave(page: Page, edit: (save: Home) => void, url = "/?scenario=harvest") {
  await action(page, saves.harvest.button);
  await editStoredSave(page, "harvest", edit);
  await page.goto(url);
}
const pack = (logs: number, stone: number) => ({
  logs,
  stone,
  firewood: 0,
  water: 0,
  food: 0,
  fur: 0,
});

test("the build bar and cabin menu show the realistic recipe", async ({ page }) => {
  await openLegacyHarvest(page, "/?scenario=harvest&rules=realistic");
  await action(page, /^Build menu/);
  await expect(card(page, "Cabin")).toContainText("Recipe · 40 logs, 20 stone · 267 h");
  await expect(card(page, "Cabin")).toContainText("In pack · logs 0/40 · stone 0/20");
  await expect(card(page, "Well")).toContainText("Recipe · 4 stone · 33 h");
  await expect(card(page, "Pantry")).toContainText("Recipe · 6 logs · 22 h");
  await expect(page.locator("#plan-menu")).toContainText(
    "Recipe · 40 logs, 20 stone · 267 h of work",
  );
  await expect(page.locator("#plan-menu")).toContainText("Shortfall · 40 logs, 20 stone");
  await chooseBuilding(page, "Well");
  await expect(page.locator("#plan-menu")).toContainText("Recipe · 4 stone · 33:00 h of work");
});

test("a realistic cabin takes deliveries, keeps stage hours across a rest and resumes realistic", async ({
  page,
}) => {
  await openLegacyHarvest(page, "/?scenario=harvest&rules=realistic");
  await reserveOpen(page);
  // Carry one log to the blueprint and deliver it.
  await editSave(page, (save) => {
    standAt(save, "K4");
    save.load = pack(1, 0);
  });
  const label = siteLabel(page, "K4");
  await expect(label).toHaveAttribute("data-text", "Stage 1/5 · 0/4 logs · 0/6 stone");
  await action(page, /^Deliver materials/);
  await expect(label).toHaveAttribute("data-text", "Stage 1/5 · 1/4 logs · 0/6 stone");
  await expect(page.locator("#inspect")).toContainText("Outstanding · 39 logs, 20 stone");
  await expect(page.locator("#inspect")).toContainText(
    "Set footings and sills · 0:00/22:00 h worked",
  );

  // With the stage's materials in and half an hour of daylight left, work until dusk.
  await editSave(page, (save) => {
    save.cabins[0].delivered = { logs: 4, stone: 6 };
    save.daylight = 30;
  });
  await expect(label).toHaveAttribute("data-text", "Stage 1/5 · 0:00/22:00 h");
  await expect(page.locator("#cabin-stage")).toHaveText("Cabin · Stage 1 of 5 · 0:00/22:00 h");
  await expect(
    page.getByRole("button", { name: "Set footings and sills · Work 1 h · 60 min", exact: true }),
  ).toBeDisabled();
  await action(page, /^Set footings and sills · Work until dusk · 30 min$/);
  await expect(page.locator("#calendar")).toContainText("Day 2");
  await expect(label).toHaveAttribute("data-text", "Stage 1/5 · 0:30/22:00 h");
  await action(page, /^Set footings and sills · Work 1 h · 60 min$/);
  await expect(label).toHaveAttribute("data-text", "Stage 1/5 · 1:30/22:00 h");

  // The save keeps the rules: the cabin, its hours and new buildings stay realistic.
  await action(page, /^Save spring day/);
  const save = await readSave(page, "harvest");
  expect(save.rules).toBe("realistic");
  expect(save.cabins[0]).toMatchObject({ rules: "realistic", stage: 0, progress: 90 });
  await page.goto("/?scenario=harvest");
  await expect(label).toHaveAttribute("data-text", "Stage 1/5 · 1:30/22:00 h");
  await expect(page.locator("#inspect")).toContainText(
    "Set footings and sills · 1:30/22:00 h worked",
  );
  await action(page, /^Build menu/);
  await expect(card(page, "Cabin")).toContainText("Recipe · 40 logs, 20 stone · 267 h");
});

test("a realistic well is built in hours of resumable work", async ({ page }) => {
  await openLegacyHarvest(page, "/?scenario=harvest&rules=realistic");
  await action(page, /^Build menu/);
  await chooseBuilding(page, "Well");
  await hoverTile(page, "H6");
  await selectTile(page, "H6");
  await expect(siteLabel(page, "H6")).toHaveAttribute("data-text", "0/4 stone");
  await editSave(page, (save) => {
    const { site } = plotAt(save, "H6");
    expect(site).toMatchObject({ kind: "Well", rules: "realistic" });
    Object.assign(site ?? {}, { delivered: 4 });
  });
  await walkTo(page, "H6");
  await expect(siteLabel(page, "H6")).toHaveAttribute("data-text", "0:00/33:00 h");
  await expect(page.locator("#inspect")).toContainText("Work · 0:00/33:00 h");
  await action(page, /^Build well · Work 1 h · 60 min$/);
  await expect(siteLabel(page, "H6")).toHaveAttribute("data-text", "1:00/33:00 h");
  await action(page, /^Save spring day/);
  await page.reload();
  await expect(page.locator("#inspect")).toContainText("Work · 1:00/33:00 h");
  await expect(page.getByRole("button", { name: /^Fill watering can at well/ })).toHaveCount(0);
});

test("a cabin begun under the quick recipe stays quick under the realistic switch", async ({
  page,
}) => {
  await openLegacyHarvest(page);
  await editSave(
    page,
    (save) => {
      standAt(save, "K4");
      save.cabins = [cabinRecord(1)];
    },
    "/?scenario=harvest&rules=realistic",
  );
  await expect(siteLabel(page, "K4")).toHaveAttribute("data-text", "Stage 2/5 · 0:00/0:12 h");
  await expect(page.locator("#inspect")).toContainText("Outstanding · 0 logs, 0 stone");
  // New buildings follow the realistic recipe.
  await action(page, /^Build menu/);
  await expect(card(page, "Cabin")).toContainText("Recipe · 40 logs, 20 stone · 267 h");
});
