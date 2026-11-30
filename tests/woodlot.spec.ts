import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { action, fellTree, objects, pausedClock, walkTo } from "./controls";

// The woodlot along the forest edge, and the gravel bar on the stream bank at L7–O7.
const woodlot = ["C1", "F1", "G1", "I1", "J1", "K1", "L1", "N1"];
const bar = ["L7", "M7", "N7", "O7"];
const shown = async (page: Page, code: string) =>
  (await objects(page)).find(
    (entry: string) => entry.startsWith(`${code} `) && entry !== `${code} settler`,
  ) ?? "";

test("fell a woodlot tree at the forest edge and drag a log home", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#terrain canvas")).toBeVisible();
  const scene: string[] = await objects(page);
  // 21 clearing trees and 16 in the woodlot, and stone enough for a realistic cabin.
  expect(scene.filter((entry) => / tree\b/.test(entry)).length).toBe(37);
  for (const code of woodlot) expect(scene).toContain(`${code} tree`);
  const stone = scene
    .flatMap((entry) => [...entry.matchAll(/(?:rock|gravel) (\d+)/g)])
    .reduce((total, match) => total + Number(match[1]), 0);
  expect(stone).toBe(22);

  await walkTo(page, "K1");
  await expect(page.locator("#inspect")).toContainText("Tree");
  await fellTree(page);
  await expect(page.locator("#inspect")).toContainText("Stump");
  await expect.poll(() => shown(page, "K1")).toMatch(/^K1 stump, \d+ logs$/);
  // The neighbouring woodlot trees still stand.
  expect(await shown(page, "J1")).toBe("J1 tree");
  await action(page, /^Pick up logs/);
  await expect(page.locator("#load")).toHaveText("1 log (1/1)");
  await walkTo(page, "K4");
  await action(page, /^Set down load/);
  await expect(page.locator("#inspect")).toContainText("On the ground · 1 log");
});

test("gather river stone on the gravel bar, one at a time until it runs out", async ({ page }) => {
  await page.goto("/");
  await walkTo(page, "L7");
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
  await expect.poll(() => shown(page, "L7")).toBe("L7 4 stone");
  // The rest of the bar is untouched.
  for (const code of bar.slice(1)) expect(await shown(page, code)).toBe(`${code} gravel 4`);
});

test("a saved spring day keeps felled woodlot trees and gathered stone", async ({ page }) => {
  await page.goto("/?scenario=harvest&rules=quick");
  await walkTo(page, "N1");
  await fellTree(page);
  await walkTo(page, "M7");
  await action(page, /^Gather river stone/);
  await action(page, /^Save spring day/);
  await page.goto("/");
  await page.getByRole("link", { name: "Resume First harvest" }).click();
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "M7");
  await expect(page.locator("#inspect")).toContainText("Gravel bar · 3 loose stone");
  await expect(page.locator("#inspect")).toContainText("On the ground · 1 stone");
  await expect.poll(() => shown(page, "N1")).toMatch(/^N1 stump, \d+ logs$/);
  expect(await shown(page, "L1")).toBe("L1 tree");
  expect(await shown(page, "L7")).toBe("L7 gravel 4");
});

/**
 * A First harvest save from before the gravel bar blocked building, with a quick-rules cabin at
 * L6 whose back row stands on the bar's stone at L7–N7, built to `stage`. The settler is at M6.
 */
async function cabinOnTheBar(page: Page, stage: number) {
  await pausedClock(page);
  await page.goto("/?scenario=harvest&rules=quick");
  await action(page, /^Save spring day/);
  await page.evaluate((stage) => {
    const key = "the-cabin.first-harvest";
    const save = JSON.parse(localStorage.getItem(key) ?? "{}");
    const m6 = { x: 12, y: 5 };
    Object.assign(save, { position: m6, selected: m6 });
    save.cabins = [
      {
        origin: { x: 11, y: 5 },
        facing: "south",
        delivered: { logs: 4, stone: 2 },
        stage,
        hearth: { fuel: 0, lit: false },
      },
    ];
    localStorage.setItem(key, JSON.stringify(save));
  }, stage);
  await page.reload();
}

test("an old save's cabin built over the gravel bar loads and goes on building", async ({
  page,
}) => {
  await cabinOnTheBar(page, 1);
  // The sills stand on the bar, so its stone under them is moved to a pile beside the cabin.
  for (const code of bar.slice(0, 3)) expect(await shown(page, code)).not.toMatch(/gravel/);
  expect(await shown(page, "O7")).toBe("O7 gravel 4");
  expect(await objects(page)).toContainEqual(expect.stringMatching(/^[A-P]\d 12 stone$/));
  await action(page, /^Raise wall posts/);
  await expect(page.locator("#inspect")).toContainText("Wall posts raised");
});

test("an old save's blueprint over the gravel bar gathers its stone when cleared", async ({
  page,
}) => {
  await cabinOnTheBar(page, 0);
  // Nothing is built yet, so the stone stays to be gathered before the sills go down.
  await expect.poll(() => shown(page, "L7")).toBe("L7 gravel 4");
  await expect(page.getByRole("button", { name: /^Set footings and sills/ })).toHaveCount(0);
  await action(page, /^Next step · Clear site$/);
  await page.clock.runFor(6 * 320);
  await expect.poll(() => shown(page, "L7")).toMatch(/^L7 gravel 3\b/);
});

test.describe("a save from before the woodlot", () => {
  const saved = JSON.parse(readFileSync("tests/fixtures/v1-browser-saves.json", "utf8"));
  test.use({
    storageState: async ({ baseURL }, use) => {
      if (!baseURL) throw Error("Browser tests require a game URL");
      await use({ cookies: [], origins: [{ origin: baseURL, localStorage: saved }] });
    },
  });
  test("gets the woodlot and gravel bar untouched", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("link", { name: "Resume First harvest" }).click();
    await expect(page.locator("#calendar")).toContainText("Day 2");
    await expect.poll(() => shown(page, "K1")).toBe("K1 tree");
    for (const code of woodlot) expect(await shown(page, code)).toBe(`${code} tree`);
    for (const code of bar) expect(await shown(page, code)).toBe(`${code} gravel 4`);
  });
});
