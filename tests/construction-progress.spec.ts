import { expect, type Page, test } from "@playwright/test";
import {
  openLegacyHarvest,
  action,
  clickTile,
  fellTree,
  hoverTile,
  objects,
  pausedClock,
  reserveOpen,
  selectTile,
  walkTo,
} from "./controls";

const terrain = (page: Page) => page.locator("#terrain");
const cabinAtK4 = async (page: Page) => (await objects(page)).find((o) => o.startsWith("K4 cabin"));
const progress = (page: Page, site: string) =>
  page.locator(`.scene-labels .site-progress[data-site="${site}"]`);

// Fell a tree, limb and buck it into two logs and drag both to the cabin, one at a time.
async function deliverLogs(page: Page, cabinTile = "K4", tree = "D4") {
  for (let log = 0; log < 2; log++) {
    await walkTo(page, tree);
    if (await page.getByRole("button", { name: /^Fell tree/ }).count()) await fellTree(page);
    await action(page, /^Pick up logs/);
    await walkTo(page, cabinTile);
    await action(page, /^Deliver materials/);
  }
}
// Work the rock at E5 and carry its two stone to the cabin.
async function deliverStone(page: Page, cabinTile = "K4") {
  await walkTo(page, "E5");
  await action(page, /^Work rock with pickaxe/);
  await action(page, /^Pick up stone/);
  await walkTo(page, cabinTile);
  await action(page, /^Deliver materials/);
}

test("delivered materials pile on the blueprint, shrink as stages use them and the new stage rises", async ({
  page,
}) => {
  // This test watches the animation, so it opts out of the suite's reduced motion.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await pausedClock(page);
  await page.goto("/?build=cabin");
  await reserveOpen(page);
  const label = progress(page, "K4");
  await expect(label).toHaveAttribute("data-text", "Stage 1/5 · 0/1 logs · 0/1 stone");
  // Hidden from assistive technology and never in the way of a click.
  await expect(page.locator(".scene-labels")).toHaveAttribute("aria-hidden", "true");
  await expect(label).toHaveCSS("pointer-events", "none");
  await expect(page.getByText("Stage 1/5")).toHaveCount(0);
  await expect(terrain(page)).toHaveAttribute("data-piles", "");
  expect(await cabinAtK4(page)).toBe("K4 cabin south stage 0");

  await deliverLogs(page);
  await expect(page.locator("#inspect")).toContainText("Delivered · 2 logs, 0 stone");
  await expect(terrain(page)).toHaveAttribute("data-piles", "K4 · 2 logs at L5");
  await expect(label).toHaveAttribute("data-text", "Stage 1/5 · 1/1 logs · 0/1 stone");
  await deliverStone(page);
  await expect(page.locator("#inspect")).toContainText("Delivered · 2 logs, 2 stone");
  await expect(terrain(page)).toHaveAttribute("data-piles", "K4 · 2 logs at L5, 2 stone at M5");
  expect(await cabinAtK4(page)).toBe("K4 cabin south stage 0, logs piled 2, stone piled 2");
  await expect(label).toHaveAttribute("data-text", "Stage 1/5 · 0:00/0:10 h");
  await expect(label).toHaveClass(/ready/);
  // Let the felled tree finish falling.
  await page.clock.runFor(1000);

  await action(page, /^Set footings and sills/);
  await expect(terrain(page)).toHaveAttribute("data-effects", "rise");
  await expect(terrain(page)).toHaveAttribute("data-piles", "K4 · 1 log at L5, 1 stone at M5");
  // The settler stands inside the sills, so the cabin shows its cutaway.
  expect(await cabinAtK4(page)).toBe(
    "K4 cabin south stage 1, cutaway, logs piled 1, stone piled 1",
  );
  await expect(label).toHaveAttribute("data-text", "Stage 2/5 · 1/2 logs");
  await page.clock.runFor(1000);
  await expect(terrain(page)).toHaveAttribute("data-effects", "");

  await deliverLogs(page, "K4", "J2");
  // Let the second tree finish falling and its chips settle.
  await page.clock.runFor(1000);
  await expect(terrain(page)).toHaveAttribute("data-piles", "K4 · 3 logs at L5, 1 stone at M5");
  await expect(label).toHaveAttribute("data-text", "Stage 2/5 · 0:00/0:12 h");
  await action(page, /^Raise wall posts/);
  await expect(terrain(page)).toHaveAttribute("data-effects", "rise");
  await expect(terrain(page)).toHaveAttribute("data-piles", "K4 · 1 log at L5, 1 stone at M5");
  await page.clock.runFor(1000);
  await expect(terrain(page)).toHaveAttribute("data-effects", "");
  for (const stage of [/^Frame and shingle roof/, /^Daub joints/, /^Build hearth/])
    await action(page, stage);
  await expect(page.locator("#inspect")).toContainText("Stone hearth ready");
  await expect(terrain(page)).toHaveAttribute("data-piles", "");
  expect(await cabinAtK4(page)).toBe("K4 cabin south stage 5, cutaway");
  // A finished cabin needs no progress label.
  await expect(label).toHaveCount(0);
});

test("reduced motion builds each stage without the rise", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await pausedClock(page);
  await page.goto("/?build=cabin");
  await reserveOpen(page);
  await deliverLogs(page);
  await deliverStone(page);
  await action(page, /^Set footings and sills/);
  await expect(page.locator("#inspect")).toContainText("Sills set");
  await expect(terrain(page)).toHaveAttribute("data-effects", "");
  await expect(terrain(page)).toHaveAttribute("data-piles", "K4 · 1 log at L5, 1 stone at M5");
});

test("an east-facing cabin keeps its piles at its east doorway side", async ({ page }) => {
  await page.goto("/?build=cabin");
  await action(page, /^Build menu/);
  await page.keyboard.press("r");
  await hoverTile(page, "L5");
  await expect(page.locator("#plan-menu")).toHaveAttribute("data-origin", "K4");
  await expect(page.locator("#plan-menu")).toContainText("Footprint · 2 × 3 tiles");
  await clickTile(page, "L5");
  // Materials go to the delivery spot at K6.
  await deliverLogs(page, "K6");
  await deliverStone(page, "K6");
  await expect(terrain(page)).toHaveAttribute("data-piles", "K4 · 2 logs at L5, 2 stone at L4");
  await expect(progress(page, "K4")).toHaveAttribute("data-text", "Stage 1/5 · 0:00/0:10 h");
});

test("a blueprint still to clear asks for clearing once its materials are in", async ({ page }) => {
  // Reserving starts the clearing on a timer; hold the clock so it waits for the pause.
  await pausedClock(page);
  await page.goto("/?build=cabin");
  await action(page, /^Build menu/);
  // E3 covers raw rock at F3 and a tree, so it needs clearing.
  await hoverTile(page, "F4");
  await expect(page.locator("#plan-menu")).toHaveAttribute("data-origin", "E3");
  await action(page, /^Reserve and clear/);
  await action(page, /^Pause clearing/);
  await expect(progress(page, "E3")).toHaveAttribute(
    "data-text",
    "Stage 1/5 · 0/1 logs · 0/1 stone",
  );
  await deliverLogs(page, "E3");
  await deliverStone(page, "E3");
  await expect(progress(page, "E3")).toHaveAttribute("data-text", "Stage 1/5 · clear the site");
});

test("an outbuilding site shows its delivered stone and rises when finished", async ({ page }) => {
  // This test watches the animation, so it opts out of the suite's reduced motion.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await pausedClock(page);
  await openLegacyHarvest(page, "/?scenario=harvest&rules=quick");
  await action(page, /^Build menu/);
  await action(page, /^Well$/);
  await selectTile(page, "H6");
  const label = progress(page, "H6");
  await expect(label).toHaveAttribute("data-text", "0/4 stone");
  await walkTo(page, "F3");
  await action(page, /^Work rock with pickaxe/);
  await action(page, /^Pick up stone/);
  await walkTo(page, "H6");
  await action(page, /^Deliver to well/);
  await expect(label).toHaveAttribute("data-text", "2/4 stone");
  await walkTo(page, "F3");
  await action(page, /^Pick up stone/);
  await walkTo(page, "H6");
  await action(page, /^Deliver to well/);
  await expect(label).toHaveAttribute("data-text", "ready to build");
  await action(page, /^Finish well/);
  await expect(label).toHaveCount(0);
  await expect(terrain(page)).toHaveAttribute("data-effects", "rise");
  await page.clock.runFor(1000);
  await expect(terrain(page)).toHaveAttribute("data-effects", "");
});
