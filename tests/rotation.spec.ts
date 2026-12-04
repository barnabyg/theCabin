import { startFromSave, cabinRecord } from "./controls";
import { expect, test } from "@playwright/test";
import {
  action,
  clickTile,
  hoverTile,
  pausedClock,
  selectTile,
  tile,
  walkTo,
  pointDoorAt,
} from "./controls";

test("R turns the cabin footprint about its doorway before reserving", async ({ page }) => {
  await page.goto("/?rules=quick");
  await action(page, /^Build menu/);
  const menu = page.locator("#plan-menu");
  await hoverTile(page, "K9");
  await expect(menu).toHaveAttribute("data-origin", "J8");
  await expect(menu).toContainText("Footprint · 3 × 2 tiles · Door faces south");
  await expect(menu).toHaveAttribute("data-blocked", /K8 · Raw rock/);
  await expect(menu).not.toHaveAttribute("data-blocked", /J10/);
  await page.keyboard.press("r");
  // The pointer still holds the doorway, now the middle of the east side.
  await expect(menu).toHaveAttribute("data-origin", "J8");
  await expect(menu).toContainText("Footprint · 2 × 3 tiles · Door faces east");
  await expect(menu).toHaveAttribute("data-blocked", /J10 · Raw rock/);
  await expect(tile(page, "J10")).toHaveAccessibleDescription("Raw rock blocks this footprint");
  await expect(page.getByRole("button", { name: "Reserve footprint" })).toBeDisabled();
  await hoverTile(page, "Q9");
  await expect(menu).toHaveAttribute("data-origin", "P8");
  await expect(menu).toContainText("Footprint · 2 × 3 tiles · Door faces east");
  await hoverTile(page, "Q10");
  await expect(menu).toHaveAttribute("data-origin", "P9");
  await expect(menu).toContainText("Footprint · 2 × 3 tiles");
  await clickTile(page, "Q10");
  await expect(menu).toBeHidden();
  const inspect = page.locator("#inspect");
  await selectTile(page, "Q11");
  await expect(inspect).toContainText("Blueprint");
  await selectTile(page, "R10");
  await expect(inspect).not.toContainText("Blueprint");

  // Materials go to the rear corner left of the east door: P11.
  await walkTo(page, "J10");
  await action(page, /^Work rock with pickaxe/);
  await action(page, /^Pick up stone/);
  await expect(page.locator("#cabin-next")).toHaveAccessibleName(/^Next step · Walk to the cabin/);
});

test("the Rotate button toggles the orientation", async ({ page }) => {
  await page.goto("/?rules=quick");
  await action(page, /^Build menu/);
  await pointDoorAt(page, "Q10");
  const menu = page.locator("#plan-menu");
  await expect(menu).toHaveAttribute("data-origin", "P9");
  await expect(menu).toContainText("Footprint · 3 × 2 tiles · Door faces south");
  await action(page, /^Rotate/);
  await expect(menu).toHaveAttribute("data-origin", "P9");
  await expect(menu).toContainText("Footprint · 2 × 3 tiles · Door faces east");
  await action(page, /^Rotate/);
  await expect(menu).toHaveAttribute("data-origin", "P9");
  await expect(menu).toContainText("Footprint · 3 × 2 tiles · Door faces south");
});

test("a turned cabin keeps its orientation through a save", async ({ page, context }) => {
  await page.goto("/?rules=quick");
  await action(page, /^Build menu/);
  await pointDoorAt(page, "Q10");
  await action(page, /^Rotate/);
  await action(page, /^Reserve footprint/);
  await action(page, /^Save First winter/);
  const reopened = await context.newPage();
  await page.close();
  await reopened.goto("/?rules=quick");
  const inspect = reopened.locator("#inspect");
  await selectTile(reopened, "Q11");
  await expect(inspect).toContainText("Blueprint");
  await selectTile(reopened, "R10");
  await expect(inspect).not.toContainText("Blueprint");
});

test("a clearing order on a turned blueprint resumes with its orientation", async ({
  page,
  context,
}) => {
  // Reserving starts the clearing on a timer; hold the clock so it waits for the pause.
  await pausedClock(page);
  await page.goto("/?rules=quick");
  await action(page, /^Build menu/);
  await page.keyboard.press("r");
  await hoverTile(page, "J9");
  await expect(page.locator("#plan-menu")).toHaveAttribute("data-origin", "I8");
  await expect(page.locator("#plan-menu")).toContainText("Footprint · 2 × 3 tiles");
  await action(page, /^Reserve and clear/);
  await action(page, /^Pause clearing/);
  await action(page, /^Save First winter/);
  const reopened = await context.newPage();
  await page.close();
  await reopened.goto("/?rules=quick");
  await expect(reopened.locator("#haul-summary")).toContainText("Paused · Cabin site");
  await expect(reopened.locator("#haul-summary")).toHaveAttribute("data-route", /^I8 → /);
  await action(reopened, /^Build menu/);
  await expect(reopened.locator("#plan-menu")).toHaveAttribute("data-origin", "I8");
  await expect(reopened.locator("#plan-menu")).toContainText(
    "Footprint · 2 × 3 tiles · Door faces east",
  );
  await expect(reopened.locator("#plan-menu")).toHaveAttribute(
    "data-blocked",
    /I10 · Reserved blueprint/,
  );
});

test("a saved clearing keeps its south-facing footprint", async ({ page }) => {
  await startFromSave(
    page,
    (home) => {
      home.storage = { x: 6, y: 5 };
      home.clearing = { x: 3, y: 3 };
    },
    "/?rules=quick",
  );
  await expect(page.locator("#haul-summary")).toContainText("Paused · Cabin site");
});

test("a saved south-facing cabin keeps its footprint", async ({ page }) => {
  await startFromSave(
    page,
    (home) => {
      home.cabins = [cabinRecord(1)];
    },
    "/?rules=quick",
  );
  await selectTile(page, "R10");
  await expect(page.locator("#inspect")).toContainText("Sills set");
  await selectTile(page, "P11");
  await expect(page.locator("#inspect")).not.toContainText("Sills set");
});
