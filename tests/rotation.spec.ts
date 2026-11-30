import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { action, clickTile, hoverTile, pausedClock, selectTile, tile, walkTo } from "./controls";

test("R turns the cabin footprint about its doorway before reserving", async ({ page }) => {
  await page.goto("/");
  await action(page, /^Build menu/);
  const menu = page.locator("#plan-menu");
  await hoverTile(page, "F4");
  await expect(menu).toHaveAttribute("data-origin", "E3");
  await expect(menu).toContainText("Footprint · 3 × 2 tiles · Door faces south");
  await expect(menu).toHaveAttribute("data-blocked", /F3 · Raw rock/);
  await expect(menu).not.toHaveAttribute("data-blocked", /E5/);
  await page.keyboard.press("r");
  // The pointer still holds the doorway, now the middle of the east side.
  await expect(menu).toHaveAttribute("data-origin", "E3");
  await expect(menu).toContainText("Footprint · 2 × 3 tiles · Door faces east");
  await expect(menu).toHaveAttribute("data-blocked", /E5 · Raw rock/);
  await expect(tile(page, "E5")).toHaveAccessibleDescription("Raw rock blocks this footprint");
  await expect(page.getByRole("button", { name: "Reserve footprint" })).toBeDisabled();
  await hoverTile(page, "L4");
  await expect(menu).toHaveAttribute("data-origin", "K3");
  await expect(menu).toContainText("Footprint · 2 × 3 tiles · Door faces east");
  await hoverTile(page, "L5");
  await expect(menu).toHaveAttribute("data-origin", "K4");
  await expect(menu).toContainText("Footprint · 2 × 3 tiles");
  await clickTile(page, "L5");
  await expect(menu).toBeHidden();
  const inspect = page.locator("#inspect");
  await selectTile(page, "L6");
  await expect(inspect).toContainText("Blueprint");
  await selectTile(page, "M5");
  await expect(inspect).not.toContainText("Blueprint");

  // Materials go to the rear corner left of the east door: K6.
  await walkTo(page, "E5");
  await action(page, /^Work rock with pickaxe/);
  await action(page, /^Pick up stone/);
  await expect(page.locator("#cabin-next")).toHaveAccessibleName(/^Next step · Walk to the cabin/);
});

test("the Rotate button toggles the orientation and named sites face south", async ({ page }) => {
  await page.goto("/");
  await action(page, /^Build menu/);
  await action(page, /^Open site/);
  const menu = page.locator("#plan-menu");
  await expect(menu).toHaveAttribute("data-origin", "K4");
  await expect(menu).toContainText("Footprint · 3 × 2 tiles · Door faces south");
  await action(page, /^Rotate/);
  await expect(menu).toHaveAttribute("data-origin", "K4");
  await expect(menu).toContainText("Footprint · 2 × 3 tiles · Door faces east");
  await action(page, /^Rotate/);
  await expect(menu).toHaveAttribute("data-origin", "K4");
  await expect(menu).toContainText("Footprint · 3 × 2 tiles · Door faces south");
  await action(page, /^Rotate/);
  await action(page, /^Open site/);
  await expect(menu).toHaveAttribute("data-origin", "K4");
  await expect(menu).toContainText("Footprint · 3 × 2 tiles · Door faces south");
});

test("a turned cabin keeps its orientation through a save", async ({ page, context }) => {
  await page.goto("/?scenario=harvest");
  await action(page, /^Build menu/);
  await action(page, /^Open site/);
  await action(page, /^Rotate/);
  await action(page, /^Reserve footprint/);
  await action(page, /^Save spring day/);
  const reopened = await context.newPage();
  await page.close();
  await reopened.goto("/?scenario=harvest");
  const inspect = reopened.locator("#inspect");
  await selectTile(reopened, "L6");
  await expect(inspect).toContainText("Blueprint");
  await selectTile(reopened, "M5");
  await expect(inspect).not.toContainText("Blueprint");
});

test("a clearing order on a turned blueprint resumes with its orientation", async ({
  page,
  context,
}) => {
  // Reserving starts the clearing on a timer; hold the clock so it waits for the pause.
  await pausedClock(page);
  await page.goto("/?scenario=harvest");
  await action(page, /^Build menu/);
  await page.keyboard.press("r");
  await hoverTile(page, "E4");
  await expect(page.locator("#plan-menu")).toHaveAttribute("data-origin", "D3");
  await expect(page.locator("#plan-menu")).toContainText("Footprint · 2 × 3 tiles");
  await action(page, /^Reserve and clear/);
  await action(page, /^Pause clearing/);
  await action(page, /^Save spring day/);
  const reopened = await context.newPage();
  await page.close();
  await reopened.goto("/?scenario=harvest");
  await expect(reopened.locator("#haul-summary")).toContainText("Paused · Cabin site");
  await expect(reopened.locator("#haul-summary")).toHaveAttribute("data-route", /^D3 → /);
  await action(reopened, /^Build menu/);
  await expect(reopened.locator("#plan-menu")).toHaveAttribute("data-origin", "D3");
  await expect(reopened.locator("#plan-menu")).toContainText(
    "Footprint · 2 × 3 tiles · Door faces east",
  );
  await expect(reopened.locator("#plan-menu")).toHaveAttribute(
    "data-blocked",
    /D5 · Reserved blueprint/,
  );
});

test.describe("saves from before cabins could turn", () => {
  const old = JSON.parse(readFileSync("tests/fixtures/v1-cabin-floor.json", "utf8"));
  const value = JSON.stringify({
    ...old,
    version: 2,
    cabins: [],
    storage: { x: 6, y: 5 },
    clearing: { x: 3, y: 3 },
  });
  test.use({
    storageState: async ({ baseURL }, use) => {
      if (!baseURL) throw Error("Browser tests require a game URL");
      await use({
        cookies: [],
        origins: [{ origin: baseURL, localStorage: [{ name: "the-cabin.first-harvest", value }] }],
      });
    },
  });
  test("load a clearing order as a south-facing footprint", async ({ page }) => {
    await page.goto("/?scenario=harvest");
    await expect(page.locator("#haul-summary")).toContainText("Paused · Cabin site");
    await expect(page.locator("#haul-summary")).toHaveAttribute("data-route", /^D4 → /);
    await action(page, /^Build menu/);
    await expect(page.locator("#plan-menu")).toHaveAttribute("data-origin", "D4");
    await expect(page.locator("#plan-menu")).toContainText(
      "Footprint · 3 × 2 tiles · Door faces south",
    );
  });
});

test.describe("an old cabin save", () => {
  const value = readFileSync("tests/fixtures/v1-cabin-floor.json", "utf8");
  test.use({
    storageState: async ({ baseURL }, use) => {
      if (!baseURL) throw Error("Browser tests require a game URL");
      await use({
        cookies: [],
        origins: [{ origin: baseURL, localStorage: [{ name: "the-cabin.first-harvest", value }] }],
      });
    },
  });
  test("loads its cabin facing south", async ({ page }) => {
    await page.goto("/?scenario=harvest");
    const inspect = page.locator("#inspect");
    await selectTile(page, "M5");
    await expect(inspect).toContainText("Sills set");
    await selectTile(page, "K6");
    await expect(inspect).not.toContainText("Sills set");
  });
});
