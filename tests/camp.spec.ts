import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import {
  action,
  fellTree,
  frameClearing,
  hearth,
  objects,
  pose,
  rightClickTile,
  selectTile,
  walkTo,
} from "./controls";
import { rest } from "./winter-route";

const pitch = /^Pitch tent/;
const night = (page: Page) => page.locator("#night");

/** Four split firewood on the ground at G6, from two logs dragged from D4. */
async function firewoodAtCamp(page: Page) {
  await walkTo(page, "D4");
  await fellTree(page);
  for (let log = 0; log < 2; log++) {
    await walkTo(page, "D4");
    await action(page, /^Pick up logs/);
    await walkTo(page, "G6");
    await action(page, /^Split 1 log/);
  }
  await expect(page.locator("#inspect")).toContainText("On the ground · 6 firewood");
}

test("the tent pitches on open ground, takes a campfire and strikes to move", async ({ page }) => {
  await page.goto("/?build=cabin");
  await expect(page.locator("#inspect")).toContainText("Tent · Packed");
  await expect(page.locator("#load")).toHaveText("Empty (0/2)");
  await walkTo(page, "D4");
  const blocked = page.getByRole("button", { name: pitch });
  await expect(blocked).toBeDisabled();
  await expect(blocked).toContainText("Tree");
  await walkTo(page, "G6");
  await expect(page.locator("#clock")).toHaveText("10h 09m");
  await action(page, pitch);
  await expect(page.locator("#clock")).toHaveText("9h 24m");
  await expect(page.locator("#inspect")).toContainText("Tent pitched");
  await expect(page.locator("#inspect")).toContainText("No campfire");
  expect(await objects(page)).toContain("G6 tent");
  await expect(page.getByRole("button", { name: pitch })).toHaveCount(0);
  // The tent blocks building on its tile.
  await action(page, /^Build menu/);
  await page.getByRole("button", { name: "G6", exact: true }).focus();
  await expect(page.locator("#plan-menu")).toHaveAttribute("data-blocked", /G6 · Tent/);
  await page.keyboard.press("Escape");
  await action(page, /^Build campfire · 15 min/);
  await expect(page.locator("#inspect")).toContainText("Campfire · 0 firewood · Unlit");
  expect(await objects(page)).toContain("G6 tent, campfire 0");
  await action(page, /^Strike tent · 20 min/);
  await expect(page.locator("#clock")).toHaveText("8h 49m");
  await expect(page.locator("#inspect")).toContainText("Tent · Packed");
  expect((await objects(page)).filter((o) => o.includes("tent"))).toEqual([]);
  await walkTo(page, "H6");
  await action(page, pitch);
  expect(await objects(page)).toContain("H6 tent");
  // A right-click back to the tent walks there but never strikes it on its own.
  await walkTo(page, "I6");
  await frameClearing(page);
  // Under load the figure may still be stepping off H6, and a click on it picks its tile.
  await expect.poll(() => pose(page)).not.toBe("walk");
  await rightClickTile(page, "H6");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "H6");
  await expect(page.getByRole("button", { name: /^Strike tent/ })).toBeEnabled();
  expect(await objects(page)).toContain("H6 tent");
});

test("a lit campfire keeps the settler warm through an autumn night in the tent", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await action(page, pitch);
  await action(page, /^Build campfire/);
  await firewoodAtCamp(page);
  await expect(night(page)).toContainText("Enough fuel for all four watches");
  await action(page, /^Add firewood/);
  await action(page, /^Add firewood/);
  await action(page, /^Light campfire/);
  await action(page, /^Wait for nightfall/);
  await expect(night(page)).toContainText("Campfire · 2 firewood · Lit");
  await expect(page.locator("#terrain")).toHaveAttribute("data-effects", "glow");
  await expect.poll(() => hearth(page)).toEqual([3]);
  for (let watch = 0; watch < 3; watch++) {
    await action(page, /^Keep watch/);
    await expect(night(page)).toContainText("Warmth · 3/3");
    await expect(night(page)).toContainText("Campfire · 1 firewood · Lit");
    if (watch < 2) await action(page, /^Add firewood/);
  }
  await action(page, /^Keep watch/);
  await expect(page.getByRole("heading", { name: "Dawn at the camp" })).toBeVisible();
});

test("without a campfire the autumn night drives the settler from the tent", async ({ page }) => {
  await page.goto("/");
  await action(page, pitch);
  await expect(night(page)).toContainText("Build a campfire beside the tent");
  await action(page, /^Wait for nightfall/);
  await expect(night(page)).toContainText("No campfire by the tent");
  await action(page, /^Keep watch/);
  await expect(night(page)).toContainText("Warmth · 1/3");
  await action(page, /^Keep watch/);
  await expect(page.getByRole("heading", { name: "Retreat to town" })).toBeVisible();
  await expect(night(page)).toContainText("Without a campfire by the tent");
});

test("wintering in the tent ends in the cold retreat even beside a lit campfire", async ({
  page,
}) => {
  const day = JSON.parse(readFileSync("tests/fixtures/winter-day7-one-firewood.json", "utf8"));
  const camp = { x: 7, y: 5 };
  Object.assign(day.market.homestead, {
    position: camp,
    selected: camp,
    tent: { pitched: camp, campfire: { fuel: 6, lit: true } },
  });
  await page.goto("/");
  await page.evaluate(
    (v) => localStorage.setItem("the-cabin.first-winter", v),
    JSON.stringify(day),
  );
  await page.goto("/?scenario=winter");
  await expect(page.locator("#calendar")).toContainText("Winter · Day 109");
  await expect(page.locator("#inspect")).toContainText("Campfire · 6 firewood · Lit");
  await expect(night(page)).toContainText("The tent loses warmth on a winter night");
  await rest(page);
  await expect(page.locator("#calendar")).toContainText("Day 110");
  await expect(page.locator("#inspect")).toContainText("Campfire · 5 firewood · Lit");
  await expect(night(page)).toContainText("Last night was unheated");
  await rest(page);
  await expect(page.getByRole("heading", { name: "Retreat to town" })).toBeVisible();
  await expect(night(page)).toContainText("Two unheated nights");
});

test("the pitched tent and campfire are saved, and older saves have it packed", async ({
  page,
}) => {
  await page.goto("/?scenario=harvest&rules=quick");
  await action(page, pitch);
  await action(page, /^Build campfire/);
  await action(page, /^Save spring day/);
  await page.reload();
  await expect.poll(() => objects(page)).toContain("G6 tent, campfire 0");
  await selectTile(page, "G6");
  await expect(page.locator("#inspect")).toContainText("Campfire · 0 firewood · Unlit");
  await expect(page.getByRole("button", { name: /^Strike tent/ })).toBeVisible();
  await page.evaluate(() => {
    const key = "the-cabin.first-harvest";
    const save = JSON.parse(localStorage.getItem(key) ?? "{}");
    delete save.tent;
    localStorage.setItem(key, JSON.stringify(save));
  });
  await page.reload();
  await expect(page.locator("#inspect")).toContainText("Settler is here");
  expect((await objects(page)).filter((o) => o.includes("tent"))).toEqual([]);
  await expect(page.locator("#inspect")).toContainText("Tent · Packed");
  await expect(page.getByRole("button", { name: pitch })).toBeEnabled();
});
