import { expect, test } from "@playwright/test";
import { action, hoverTile, pausedClock, reserveOpen, routeShown, walkTo } from "./controls";

test("hovering a tile names it, prices the walk there and draws the route", async ({ page }) => {
  await page.goto("/");
  const tip = page.locator("#plan-tip");
  expect(await routeShown(page)).toBe(false);
  await hoverTile(page, "G4");
  await expect(tip).toHaveText("2 min walk");
  await expect(tip).toHaveAttribute("data-tile", "G4");
  await expect(tip).not.toHaveClass(/blocked/);
  await expect.poll(() => routeShown(page)).toBe(true);
  // The settler's own tile needs no route.
  await hoverTile(page, "G6");
  await expect(tip).toHaveText("Settler is here");
  await expect(tip).toHaveAttribute("data-tile", "G6");
  await expect.poll(() => routeShown(page)).toBe(false);
  await page.mouse.move(2, 2);
  await expect(tip).toBeHidden();
});

test("a loaded settler's walk preview costs the loaded pace", async ({ page }) => {
  await page.goto("/");
  await walkTo(page, "C6");
  await action(page, /^Fell tree/);
  await action(page, /^Pick up logs/);
  await expect(page.locator("#load")).toContainText("2 logs");
  await hoverTile(page, "G4");
  // Four steps east and two north at two minutes a step.
  await expect(page.locator("#plan-tip")).toHaveText("12 min walk");
  await expect(page.locator("#plan-tip")).toHaveAttribute("data-tile", "G4");
});

test("no walk preview shows while a haul runs or the build menu is open", async ({ page }) => {
  await pausedClock(page);
  await page.goto("/");
  const tip = page.locator("#plan-tip");
  await reserveOpen(page);
  await walkTo(page, "D4");
  await action(page, /^Fell tree/);
  await action(page, /^Repeat haul · logs to the cabin/);
  await expect(page.locator("#haul")).toContainText("Hauling");
  await hoverTile(page, "G4");
  await expect(tip).toBeHidden();
  expect(await routeShown(page)).toBe(false);
  await action(page, /^Pause haul/);
  await hoverTile(page, "G5");
  await expect(tip).toContainText(/^\d+ min walk$/);
  await expect(tip).toHaveAttribute("data-tile", "G5");
  await action(page, /^Build menu/);
  await hoverTile(page, "L5");
  await expect(tip).not.toContainText("min walk");
  expect(await routeShown(page)).toBe(false);
});
