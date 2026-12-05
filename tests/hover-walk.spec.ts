import { expect, test } from "@playwright/test";
import { action, fellTree, hoverTile, pausedClock, reserveOpen, walkTo } from "./controls";

test("hovering a tile names it and prices the walk there", async ({ page }) => {
  await page.goto("/?rules=quick");
  const tip = page.locator("#plan-tip");
  await hoverTile(page, "L9");
  await expect(tip).toHaveText("L9 · 2 min walk");
  await expect(tip).toHaveAttribute("data-tile", "L9");
  await expect(tip).not.toHaveClass(/blocked/);
  // The settler's own tile needs no walk.
  await hoverTile(page, "L11");
  await expect(tip).toHaveText("L11 · Settler is here · 2 food");
  await expect(tip).toHaveAttribute("data-tile", "L11");
  await page.mouse.move(2, 2);
  await expect(tip).toBeHidden();
});

test("a settler dragging a log previews the walk at the drag pace", async ({ page }) => {
  await page.goto("/?rules=quick");
  await walkTo(page, "H11");
  await fellTree(page);
  await action(page, /^Pick up logs/);
  await expect(page.locator("#load")).toHaveText("1 log (1/1)");
  await hoverTile(page, "L9");
  // Four steps east and two north at three minutes a step.
  await expect(page.locator("#plan-tip")).toHaveText("L9 · 18 min walk");
  await expect(page.locator("#plan-tip")).toHaveAttribute("data-tile", "L9");
});

test("a settler carrying stone previews the walk at the loaded pace", async ({ page }) => {
  await page.goto("/?rules=quick");
  await walkTo(page, "J10");
  await action(page, /^Work rock/);
  await action(page, /^Pick up stone/);
  await expect(page.locator("#load")).toHaveText("2 stone (2/2)");
  await hoverTile(page, "L9");
  // Two steps east and one north at two minutes a step.
  await expect(page.locator("#plan-tip")).toHaveText("L9 · 6 min walk");
});

test("no walk preview shows while a haul runs or the build menu is open", async ({ page }) => {
  await pausedClock(page);
  await page.goto("/?rules=quick");
  const tip = page.locator("#plan-tip");
  await reserveOpen(page);
  await walkTo(page, "I9");
  await fellTree(page);
  await action(page, /^Repeat haul · logs to the cabin/);
  await expect(page.locator("#haul")).toContainText("Hauling");
  await hoverTile(page, "L9");
  await expect(tip).toBeHidden();
  await action(page, /^Pause haul/);
  // Let the paused renderer move the settler and log off the starting tile before picking.
  await page.clock.runFor(32);
  await hoverTile(page, "L10");
  await expect(tip).toContainText(/^L10 · \d+ min walk$/);
  await expect(tip).toHaveAttribute("data-tile", "L10");
  await action(page, /^Build menu/);
  await hoverTile(page, "Q10");
  await expect(tip).not.toContainText("min walk");
});
