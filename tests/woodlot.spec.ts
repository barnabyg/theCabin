import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { action, objects, walkTo } from "./controls";

// The woodlot along the forest edge, and the gravel bar on the stream bank at L7–O7.
const woodlot = ["C1", "F1", "G1", "I1", "J1", "K1", "L1", "N1"];
const bar = ["L7", "M7", "N7", "O7"];
const shown = async (page: Parameters<typeof objects>[0], code: string) =>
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
  await action(page, /^Fell tree/);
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
  await page.goto("/?scenario=harvest");
  await walkTo(page, "N1");
  await action(page, /^Fell tree/);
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
