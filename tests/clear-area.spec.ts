import { expect, test } from "@playwright/test";
import { finishDeliveredCabin, action, selectTile, pointDoorAt } from "./controls";

test("clear the chosen cabin footprint, store each load and build from the stockpile", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T12:01:00Z"));
  await page.goto("/");
  await action(page, /^Build menu/);
  await pointDoorAt(page, "E5");
  await expect(page.getByRole("button", { name: "Reserve footprint" })).toBeDisabled();
  await action(page, /^Return to clearing/);
  await action(page, /^Mark storage area/); // G6, where the settler starts
  await action(page, /^Build menu/);
  await selectTile(page, "G6");
  await expect(page.locator("#plan-menu")).toHaveAttribute("data-blocked", /G6 · Storage area/);
  await expect(page.getByRole("button", { name: "Reserve footprint" })).toBeDisabled();
  await pointDoorAt(page, "E5");
  await expect(page.locator("#plan-menu")).toContainText("go to the storage area");
  await action(page, /^Reserve and clear$/);
  await expect(page.locator("#haul")).toContainText("Clearing · Cabin site");
  await expect(page.locator("#haul-summary")).toHaveAttribute("data-route", /^D4 → /);
  await page.clock.runFor(7 * 320);
  await action(page, /^Pause clearing/);
  // Fell, clear the stump, pick up one log and drag it four tiles toward storage.
  await expect(page.locator("#load")).toHaveText("1 log (1/1)");
  const clock = await page.locator("#clock").textContent();
  await page.clock.runFor(5000);
  expect(await page.locator("#clock").textContent()).toBe(clock);
  await action(page, /^Resume clearing/);
  await page.clock.runFor(30000);
  // The blueprint was reserved first, so the cabin guide takes over without the Build menu.
  await expect(page.locator("#haul")).toBeHidden();
  await expect(page.locator("#message")).toContainText("Cabin site cleared");
  await expect(page.locator("#cabin-guide")).toBeVisible();
  await expect(page.locator("#inspect")).toContainText("On the ground · 4 logs, 2 stone");
  await expect(page.locator("#clock")).toHaveText("8h 14m");
  await selectTile(page, "C4");
  await expect(page.locator("#inspect")).toContainText("Tree");
  for (const material of ["logs", "stone"]) {
    await selectTile(page, "G6");
    const walk = page.getByRole("button", { name: /^Walk here/ });
    if (await walk.count()) await walk.click();
    await action(page, new RegExp(`^Repeat haul · ${material} to the cabin`));
    await page.clock.runFor(25000);
  }
  await finishDeliveredCabin(page);
  await expect(page.locator("#inspect")).toContainText("Stone hearth ready");
});

test("save a loaded clearing trip and resume after an overnight rest", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T12:01:00Z"));
  await page.goto("/?scenario=harvest");
  await action(page, /^Mark storage area/);
  await action(page, /^Build menu/);
  await pointDoorAt(page, "E5");
  await action(page, /^Reserve and clear/);
  await page.clock.runFor(7 * 320);
  await action(page, /^Save spring day/);
  await page.reload();
  await expect(page.locator("#haul")).toContainText("Paused");
  await expect(page.locator("#load")).toHaveText("1 log (1/1)");
  await action(page, /^Rest until tomorrow/);
  await action(page, /^Resume clearing/);
  await page.clock.runFor(30000);
  await expect(page.locator("#message")).toContainText("Cabin site cleared");
  await expect(page.locator("#inspect")).toContainText("4 logs, 2 stone");
});

test("reserve the wooded site over its tree and rock, propose storage and restart clearing", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T12:01:00Z"));
  await page.goto("/");
  await action(page, /^Build menu/);
  await pointDoorAt(page, "E5");
  const menu = page.locator("#plan-menu");
  await expect(menu).toHaveAttribute("data-blocked", /D4 · Tree/);
  await expect(menu).toContainText("the nearest open ground");
  await action(page, /^Reserve and clear$/);
  // The proposed storage tile is where the clearing order sends its loads.
  const route = await page.locator("#haul-summary").getAttribute("data-route");
  const storage = route?.match(/→ (\w+)$/)?.[1];
  if (!storage) throw new Error("No storage proposed");
  await action(page, /^Pause clearing/);
  await action(page, /^Cancel clearing/);
  // Cancelling keeps the blueprint and the guide offers to restart the clearing.
  const guide = page.locator("#cabin-guide");
  await expect(guide).toContainText("Fell the trees and break the rock");
  await action(page, /^Next step · Clear site$/);
  await page.clock.runFor(35000);
  await expect(page.locator("#message")).toContainText("Cabin site cleared");
  await expect(guide).not.toContainText("Fell the trees and break the rock");
  await selectTile(page, storage);
  await expect(page.locator("#inspect")).toContainText("Storage area");
  await expect(page.locator("#inspect")).toContainText("4 logs, 2 stone");
  // Deliver through the guide until the sills can be set.
  const next = guide.getByRole("button");
  for (let step = 0; step < 30 && !(await next.textContent())?.startsWith("Set footings"); step++)
    await next.click();
  await next.click();
  await expect(page.locator("#inspect")).toContainText("Sills set");
});
