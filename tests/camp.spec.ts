import { expect, test } from "@playwright/test";
import {
  action,
  frameClearing,
  hearth,
  objects,
  plotAt,
  pose,
  rightClickTile,
  startFromSave,
  walkTo,
} from "./controls";
import { rest } from "./winter-route";

const pitch = /^Pitch tent/;

test("the tent pitches on open ground, takes a campfire and strikes to move", async ({ page }) => {
  await page.goto("/?rules=quick");
  await expect(page.locator("#inspect")).toContainText("Tent · Packed");
  await expect(page.locator("#load")).toHaveText("Empty (0/2)");
  await walkTo(page, "I9");
  const blocked = page.getByRole("button", { name: pitch });
  await expect(blocked).toBeDisabled();
  await expect(blocked).toContainText("Tree");
  await walkTo(page, "L11");
  await expect(page.locator("#clock")).toHaveText("10h 58m");
  await action(page, pitch);
  await expect(page.locator("#clock")).toHaveText("10h 13m");
  await expect(page.locator("#inspect")).toContainText("Tent pitched");
  await expect(page.locator("#inspect")).toContainText("No campfire");
  expect(await objects(page)).toContain("L11 tent");
  await expect(page.getByRole("button", { name: pitch })).toHaveCount(0);
  // The tent blocks building on its tile.
  await action(page, /^Build menu/);
  await page.getByRole("button", { name: "L11", exact: true }).focus();
  await expect(page.locator("#plan-menu")).toHaveAttribute("data-blocked", /L11 · Tent/);
  await page.keyboard.press("Escape");
  await action(page, /^Build campfire · 15 min/);
  await expect(page.locator("#inspect")).toContainText("Campfire · 0 firewood · Unlit");
  expect(await objects(page)).toContain("L11 tent, campfire 0");
  await action(page, /^Strike tent · 20 min/);
  await expect(page.locator("#clock")).toHaveText("9h 38m");
  await expect(page.locator("#inspect")).toContainText("Tent · Packed");
  expect((await objects(page)).filter((o) => o.includes("tent"))).toEqual([]);
  await walkTo(page, "M11");
  await action(page, pitch);
  expect(await objects(page)).toContain("M11 tent");
  // A right-click back to the tent walks there but never strikes it on its own.
  await walkTo(page, "N11");
  await frameClearing(page);
  // Under load the figure may still be stepping off M11, and a click on it picks its tile.
  await expect.poll(() => pose(page)).not.toBe("walk");
  await rightClickTile(page, "M11");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "M11");
  await expect(page.getByRole("button", { name: /^Strike tent/ })).toBeEnabled();
  expect(await objects(page)).toContain("M11 tent");
});

test("a lit campfire keeps the settler warm through an autumn night in the tent", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  // Splitting firewood at camp is covered by night.spec.ts and firewood.spec.ts.
  await startFromSave(page, (home) => {
    plotAt(home, "L11").stock.firewood = 6;
  });
  await action(page, pitch);
  await action(page, /^Build campfire/);
  await action(page, /^Add firewood/);
  await action(page, /^Add firewood/);
  await action(page, /^Light campfire/);
  await expect.poll(() => hearth(page)).toEqual([0]);
  await rest(page);
  await expect(page.locator("#inspect")).toContainText("Campfire · 1 firewood · Lit");
  await expect(page.locator("#tutorial-step")).toContainText("Buy turnip seed");
});

test("a cold autumn night leaves the lesson unfinished", async ({ page }) => {
  await page.goto("/");
  await action(page, pitch);
  await rest(page);
  await expect(page.locator("#calendar")).toContainText("Day 2");
  await expect(page.locator("#tutorial-step")).toContainText("Build a campfire");
});
