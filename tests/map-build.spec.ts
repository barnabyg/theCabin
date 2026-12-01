import { expect, type Page, test } from "@playwright/test";
import {
  openLegacyHarvest,
  action,
  cameraOf,
  ghost,
  hoverTile,
  objects,
  screenOf,
  setCamera,
  pointDoorAt,
} from "./controls";

// Placing and building on the map. Assertions read DOM state and the scene's test hook,
// never pixels.

const tip = (page: Page) => page.locator("#plan-tip");
test("the placement ghost follows the pointer, shows why a site is blocked and turns", async ({
  page,
}) => {
  await page.goto("/?build=cabin");
  await expect(page.locator("canvas.scene-3d")).toBeVisible();
  await action(page, /^Build menu/);
  // Pointing at the doorway tile anchors the footprint.
  await hoverTile(page, "K5");
  await expect.poll(() => ghost(page)).toBe("J4 Cabin south allowed");
  await expect(tip(page)).toHaveText("Click to place");
  await expect(tip(page)).not.toHaveClass(/blocked/);
  await expect(page.locator("#plan-menu")).toHaveAttribute("data-origin", "J4");
  await expect(page.locator("#plan-menu")).toContainText("Footprint · 3 × 2 tiles");

  await hoverTile(page, "D5");
  await expect.poll(() => ghost(page)).toBe("C4 Cabin south blocked");
  await expect(tip(page)).toHaveText(/^Blocked · /);
  await expect(tip(page)).toHaveAttribute(
    "data-blocked",
    /^C4 · Tree( \/ [A-P][1-7] · [A-Za-z ]+){2}$/,
  );
  await expect(tip(page)).toHaveClass(/blocked/);
  await expect(page.getByRole("button", { name: /^Reserve footprint/ })).toBeDisabled();

  // R turns the plan instead of tilting the camera; the Rotate button turns it back.
  const pitch = (await cameraOf(page)).pitch;
  await page.keyboard.press("r");
  await expect.poll(() => ghost(page)).toMatch(/ Cabin east /);
  expect((await cameraOf(page)).pitch).toBe(pitch);
  await action(page, /^Rotate/);
  await expect.poll(() => ghost(page)).toMatch(/ Cabin south /);

  // Off the map only the ground outline stays.
  await hoverTile(page, "K5");
  await expect.poll(() => ghost(page)).toBe("J4 Cabin south allowed");
  await page.mouse.move(5, 5);
  await expect.poll(() => ghost(page)).toMatch(/ outline$/);
  await expect(tip(page)).toBeHidden();
});

test("places a cabin from a turned and tilted camera", async ({ page }) => {
  await page.goto("/?build=cabin");
  await expect(page.locator("canvas.scene-3d")).toBeVisible();
  await action(page, /^Build menu/);
  // Look back from the north-east, high over the clearing.
  await setCamera(page, { x: 9, z: 4, yaw: 2.6, pitch: 1.05, distance: 15 });
  await hoverTile(page, "K5");
  await expect.poll(() => ghost(page)).toBe("J4 Cabin south allowed");
  await page.keyboard.press("r");
  await expect.poll(() => ghost(page)).toMatch(/^\w\d Cabin east allowed$/);
  const planned = (await ghost(page)).split(" ")[0];
  const at = await screenOf(page, "K5");
  await page.mouse.click(at.x, at.y);
  await expect(page.locator("#message")).toHaveText("Cabin footprint reserved.");
  await expect.poll(() => ghost(page)).toBe("");
  expect(await objects(page)).toContain(`${planned} cabin east stage 0`);
});

test("reserves and clears the wooded site, then hands over to the cabin guide", async ({
  page,
}) => {
  await page.goto("/?build=cabin");
  await action(page, /^Build menu/);
  await pointDoorAt(page, "E5");
  await expect.poll(() => ghost(page)).toBe("D4 Cabin south blocked");
  await action(page, /^Reserve and clear/);
  await expect(page.locator("#haul")).toContainText("Clearing · Cabin site");
  await expect(page.locator("#haul-summary")).toHaveAttribute("data-route", /^D4 → /);
  await expect.poll(() => ghost(page)).toBe("");
  // The blueprint marks the tiles still to clear until the settler has cleared them.
  expect((await objects(page)).some((o) => o.startsWith("D4 cabin south stage 0, clear "))).toBe(
    true,
  );
  await expect(page.locator("#haul")).toBeHidden({ timeout: 60_000 });
  await expect(page.locator("#message")).toContainText("Cabin site cleared");
  expect(await objects(page)).toContain("D4 cabin south stage 0");
});

test("places an outbuilding with its own ghost and progress label", async ({ page }) => {
  await openLegacyHarvest(page, "/?scenario=harvest&rules=quick");
  await action(page, /^Build menu/);
  await action(page, /^Well$/);
  await hoverTile(page, "H6");
  await expect.poll(() => ghost(page)).toBe("H6 Well allowed");
  await expect(tip(page)).toHaveText("Click to place");
  const at = await screenOf(page, "H6");
  await page.mouse.click(at.x, at.y);
  await expect.poll(() => ghost(page)).toBe("");
  await expect(page.locator('.scene-labels .site-progress[data-site="H6"]')).toHaveAttribute(
    "data-text",
    "0/4 stone",
  );
  expect(await objects(page)).toContain("H6 well blueprint 0");
});
