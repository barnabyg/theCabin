import { expect, test, type Page } from "@playwright/test";
import { project, view } from "../src/map-camera";
import { action, reserveOpen, walkTo, wholeMap } from "./controls";

const hoverTile = (page: Page, code: string) =>
  page.getByRole("button", { name: code, exact: true }).hover();

// Device pixels around a ground point, read straight from the map canvas.
const sample = (page: Page, x: number, z: number) => {
  const p = project([x, 0, z]);
  const point = { x: p.x / view.width, y: p.y / view.height };
  return page.locator("#terrain canvas").evaluate((node, point) => {
    if (!(node instanceof HTMLCanvasElement)) return [];
    const ctx = node.getContext("2d");
    if (!ctx) return [];
    return Array.from(
      ctx.getImageData(point.x * node.width - 6, point.y * node.height - 6, 12, 12).data,
    );
  }, point);
};

test("hovering a tile names it and prices the walk there", async ({ page }) => {
  await page.goto("/");
  await wholeMap(page);
  const tip = page.locator("#plan-tip");
  const between = await sample(page, 6.5, 4.5);
  const aside = await sample(page, 8.5, 4.5);
  await hoverTile(page, "G4");
  await expect(tip).toHaveText("G4 · 2 min walk");
  await expect(tip).not.toHaveClass(/blocked/);
  // The dotted route passes G5 on its way from the settler at G6; H5 stays untouched.
  await expect.poll(async () => (await sample(page, 6.5, 4.5)).join()).not.toBe(between.join());
  expect((await sample(page, 8.5, 4.5)).join()).toBe(aside.join());
  await hoverTile(page, "G6");
  await expect(tip).toHaveText("G6 · Settler is here");
  await page.mouse.move(2, 2);
  await expect(tip).toBeHidden();
  await expect.poll(async () => (await sample(page, 6.5, 4.5)).join()).toBe(between.join());
});

test("a loaded settler's walk preview costs the loaded pace", async ({ page }) => {
  await page.goto("/");
  await walkTo(page, "C6");
  await action(page, /^Fell tree/);
  await action(page, /^Pick up logs/);
  await expect(page.locator("#load")).toContainText("2 logs");
  await hoverTile(page, "G4");
  // Four steps east and two north at two minutes a step.
  await expect(page.locator("#plan-tip")).toHaveText("G4 · 12 min walk");
});

test("no walk preview shows while a haul runs or the build menu is open", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T12:01:00Z"));
  await page.goto("/");
  const tip = page.locator("#plan-tip");
  await reserveOpen(page);
  await walkTo(page, "D4");
  await action(page, /^Fell tree/);
  await action(page, /^Repeat haul · logs to K4/);
  await expect(page.locator("#haul")).toContainText("Hauling");
  await hoverTile(page, "G4");
  await expect(tip).toBeHidden();
  await action(page, /^Pause haul/);
  await hoverTile(page, "G5");
  await expect(tip).toContainText(/^G5 · \d+ min walk$/);
  await action(page, /^Build menu/);
  await hoverTile(page, "L5");
  await expect(tip).not.toContainText("min walk");
});
