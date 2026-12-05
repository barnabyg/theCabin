import { expect, type Page, test } from "@playwright/test";
import {
  action,
  at,
  cabinRecord,
  fellTree,
  objects,
  pausedClock,
  standAt,
  startFromSave,
  walkTo,
} from "./controls";

// The woodlot along the forest edge, and the gravel bar on the stream bank at Q12–T12.
const woodlot = ["H6", "K6", "L6", "N6", "O6", "P6", "Q6", "S6"];
const bar = ["Q12", "R12", "S12", "T12"];
// A seasonal mushroom patch can share a plot with timber or gravel.
const resources = async (page: Page) =>
  (await objects(page)).map((entry: string) => entry.replace(/, mushrooms$/, ""));
const shown = async (page: Page, code: string) =>
  (await resources(page)).find(
    (entry: string) => entry.startsWith(`${code} `) && entry !== `${code} settler`,
  ) ?? "";

test("fell a woodlot tree at the forest edge and drag a log home", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#terrain canvas")).toBeVisible();
  const scene: string[] = await resources(page);
  // 21 clearing trees and 16 in the woodlot, and stone enough for a realistic cabin.
  expect(
    scene.filter((entry) => /^[F-U](?:[6-9]|1[0-2]) /.test(entry) && / tree\b/.test(entry)).length,
  ).toBe(37);
  for (const code of woodlot) expect(scene).toContain(`${code} tree`);
  const stone = scene
    .flatMap((entry) => [...entry.matchAll(/(?:rock|gravel) (\d+)/g)])
    .reduce((total, match) => total + Number(match[1]), 0);
  expect(stone).toBe(22);

  await walkTo(page, "P6");
  await expect(page.locator("#inspect")).toContainText("Tree");
  await fellTree(page);
  await expect(page.locator("#inspect")).toContainText("Stump");
  await expect.poll(() => shown(page, "P6")).toMatch(/^P6 stump, \d+ logs$/);
  // The neighbouring woodlot trees still stand.
  expect(await shown(page, "O6")).toBe("O6 tree");
  await action(page, /^Pick up logs/);
  await expect(page.locator("#load")).toHaveText("1 log (1/1)");
  await walkTo(page, "P9");
  await action(page, /^Set down log/);
  await expect(page.locator("#inspect")).toContainText("On the ground · 1 log");
});

test("gather river stone on the gravel bar, one at a time until it runs out", async ({ page }) => {
  await page.goto("/");
  await walkTo(page, "Q12");
  await expect(page.locator("#inspect")).toContainText(
    "Gravel bar · 4 loose stone to gather, 40 min each",
  );
  const before = await page.locator("#clock").textContent();
  await action(page, /^Gather river stone · 1 of 4/);
  await expect(page.locator("#clock")).not.toHaveText(before ?? "");
  await expect(page.locator("#inspect")).toContainText("Gravel bar · 3 loose stone");
  await expect(page.locator("#inspect")).toContainText("On the ground · 1 stone");
  for (const left of [3, 2, 1])
    await action(page, new RegExp(`^Gather river stone · 1 of ${left}`));
  await expect(page.locator("#inspect")).not.toContainText("Gravel bar");
  await expect(page.locator("#inspect")).toContainText("On the ground · 4 stone");
  await expect(page.getByRole("button", { name: /^Gather river stone/ })).toHaveCount(0);
  await expect.poll(() => shown(page, "Q12")).toBe("Q12 4 stone");
  // The rest of the bar is untouched.
  for (const code of bar.slice(1)) expect(await shown(page, code)).toBe(`${code} gravel 4`);
});

test("a saved campaign day keeps felled woodlot trees and gathered stone", async ({ page }) => {
  await page.goto("/?rules=quick");
  await walkTo(page, "S6");
  await fellTree(page);
  await walkTo(page, "R12");
  await action(page, /^Gather river stone/);
  await action(page, /^Save First winter/);
  await page.goto("/");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "R12");
  await expect(page.locator("#inspect")).toContainText("Gravel bar · 3 loose stone");
  await expect(page.locator("#inspect")).toContainText("On the ground · 1 stone");
  await expect.poll(() => shown(page, "S6")).toMatch(/^S6 stump, \d+ logs$/);
  expect(await shown(page, "Q6")).toBe("Q6 tree");
  expect(await shown(page, "Q12")).toBe("Q12 gravel 4");
});

/**
 * A First winter save from before the gravel bar blocked building, with a quick-rules cabin at
 * Q11 whose back row stands on the bar's stone at Q12–S12, built to `stage`. The settler is at R11.
 */
async function cabinOnTheBar(page: Page, stage: number) {
  await pausedClock(page);
  await startFromSave(
    page,
    (save) => {
      standAt(save, "R11");
      save.cabins = [cabinRecord(stage, { origin: at("Q11") })];
    },
    "/?rules=quick",
  );
}

test("an old save's cabin built over the gravel bar loads and goes on building", async ({
  page,
}) => {
  await cabinOnTheBar(page, 1);
  // The sills stand on the bar, so its stone under them is moved to a pile beside the cabin.
  for (const code of bar.slice(0, 3)) expect(await shown(page, code)).not.toMatch(/gravel/);
  expect(await shown(page, "T12")).toBe("T12 gravel 4");
  expect(await objects(page)).toContainEqual(expect.stringMatching(/^[F-U]\d+ 12 stone$/));
  await action(page, /^Raise wall posts/);
  await expect(page.locator("#inspect")).toContainText("Wall posts raised");
});

test("an old save's blueprint over the gravel bar gathers its stone when cleared", async ({
  page,
}) => {
  await cabinOnTheBar(page, 0);
  // Nothing is built yet, so the stone stays to be gathered before the sills go down.
  await expect.poll(() => shown(page, "Q12")).toBe("Q12 gravel 4");
  await expect(page.getByRole("button", { name: /^Set footings and sills/ })).toHaveCount(0);
  await action(page, /^Next step · Clear site$/);
  await page.clock.runFor(6 * 320);
  await expect.poll(() => shown(page, "Q12")).toMatch(/^Q12 gravel 3\b/);
});

test("a fresh campaign has the full woodlot and gravel bar", async ({ page }) => {
  await page.goto("/");
  await expect.poll(() => shown(page, "P6")).toBe("P6 tree");
  for (const code of woodlot) expect(await shown(page, code)).toBe(`${code} tree`);
  for (const code of bar) expect(await shown(page, code)).toBe(`${code} gravel 4`);
});
