import { expect, type Page, test } from "@playwright/test";
import {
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
const cabinAtP9 = async (page: Page) => (await objects(page)).find((o) => o.startsWith("P9 cabin"));
const progress = (page: Page, site: string) =>
  page.locator(`.scene-labels .site-progress[data-site="${site}"]`);

// Fell a tree, limb and buck it into two logs and drag both to the cabin, one at a time.
async function deliverLogs(page: Page, cabinTile = "P9", tree = "I9") {
  for (let log = 0; log < 2; log++) {
    await walkTo(page, tree);
    if (await page.getByRole("button", { name: /^Fell tree/ }).count()) await fellTree(page);
    await action(page, /^Pick up logs/);
    await walkTo(page, cabinTile);
    await action(page, /^Deliver materials/);
  }
}
// Work the rock at J10 and carry its two stone to the cabin.
async function deliverStone(page: Page, cabinTile = "P9") {
  await walkTo(page, "J10");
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
  await page.goto("/?rules=quick");
  await reserveOpen(page);
  const label = progress(page, "P9");
  await expect(label).toHaveAttribute("data-text", "Stage 1/5 · 0/1 logs · 0/1 stone");
  // Hidden from assistive technology and never in the way of a click.
  await expect(page.locator(".scene-labels")).toHaveAttribute("aria-hidden", "true");
  await expect(label).toHaveCSS("pointer-events", "none");
  await expect(page.getByText("Stage 1/5")).toHaveCount(0);
  await expect(terrain(page)).toHaveAttribute("data-piles", "");
  expect(await cabinAtP9(page)).toBe("P9 cabin south stage 0");

  await deliverLogs(page);
  await expect(page.locator("#inspect")).toContainText("Delivered · 2 logs, 0 stone");
  await expect(terrain(page)).toHaveAttribute("data-piles", "P9 · 2 logs at Q10");
  await expect(label).toHaveAttribute("data-text", "Stage 1/5 · 1/1 logs · 0/1 stone");
  await deliverStone(page);
  await expect(page.locator("#inspect")).toContainText("Delivered · 2 logs, 2 stone");
  await expect(terrain(page)).toHaveAttribute("data-piles", "P9 · 2 logs at Q10, 2 stone at R10");
  expect(await cabinAtP9(page)).toBe("P9 cabin south stage 0, logs piled 2, stone piled 2");
  await expect(label).toHaveAttribute("data-text", "Stage 1/5 · 0:00/0:10 h");
  await expect(label).toHaveClass(/ready/);
  // Let the felled tree finish falling.
  await page.clock.runFor(1000);

  await action(page, /^Set footings and sills/);
  await expect(terrain(page)).toHaveAttribute("data-effects", "rise");
  await expect(terrain(page)).toHaveAttribute("data-piles", "P9 · 1 log at Q10, 1 stone at R10");
  // The settler stands inside the sills, so the cabin shows its cutaway.
  expect(await cabinAtP9(page)).toBe(
    "P9 cabin south stage 1, cutaway, logs piled 1, stone piled 1",
  );
  await expect(label).toHaveAttribute("data-text", "Stage 2/5 · 1/2 logs");
  await page.clock.runFor(1000);
  await expect(terrain(page)).toHaveAttribute("data-effects", "");

  await deliverLogs(page, "P9", "O7");
  // Let the second tree finish falling and its chips settle.
  await page.clock.runFor(1000);
  await expect(terrain(page)).toHaveAttribute("data-piles", "P9 · 3 logs at Q10, 1 stone at R10");
  await expect(label).toHaveAttribute("data-text", "Stage 2/5 · 0:00/0:12 h");
  await action(page, /^Raise wall posts/);
  await expect(terrain(page)).toHaveAttribute("data-effects", "rise");
  await expect(terrain(page)).toHaveAttribute("data-piles", "P9 · 1 log at Q10, 1 stone at R10");
  await page.clock.runFor(1000);
  await expect(terrain(page)).toHaveAttribute("data-effects", "");
  const partial = await cabinAtP9(page);
  await action(page, /^Save First winter/);
  await page.reload();
  await expect.poll(() => cabinAtP9(page)).toBe(partial);
  await expect(terrain(page)).toHaveAttribute("data-piles", "P9 · 1 log at Q10, 1 stone at R10");
  await selectTile(page, "P9");
  for (const stage of [/^Frame and shingle roof/, /^Daub joints/, /^Build hearth/])
    await action(page, stage);
  await expect(page.locator("#inspect")).toContainText("Stone hearth ready");
  await expect(terrain(page)).toHaveAttribute("data-piles", "");
  expect(await cabinAtP9(page)).toBe("P9 cabin south stage 5, cutaway");
  // A finished cabin needs no progress label.
  await expect(label).toHaveCount(0);
});

test("reduced motion builds each stage without the rise", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await pausedClock(page);
  await page.goto("/?rules=quick");
  await reserveOpen(page);
  await deliverLogs(page);
  await deliverStone(page);
  await action(page, /^Set footings and sills/);
  await expect(page.locator("#inspect")).toContainText("Sills set");
  await expect(terrain(page)).toHaveAttribute("data-effects", "");
  await expect(terrain(page)).toHaveAttribute("data-piles", "P9 · 1 log at Q10, 1 stone at R10");
});

test("an east-facing cabin keeps its piles at its east doorway side", async ({ page }) => {
  await page.goto("/?rules=quick");
  await action(page, /^Build menu/);
  await page.keyboard.press("r");
  await hoverTile(page, "Q10");
  await expect(page.locator("#plan-menu")).toHaveAttribute("data-origin", "P9");
  await expect(page.locator("#plan-menu")).toContainText("Footprint · 2 × 3 tiles");
  await clickTile(page, "Q10");
  // Materials go to the delivery spot at P11.
  await deliverLogs(page, "P11");
  await deliverStone(page, "P11");
  await expect(terrain(page)).toHaveAttribute("data-piles", "P9 · 2 logs at Q10, 2 stone at Q9");
  await expect(progress(page, "P9")).toHaveAttribute("data-text", "Stage 1/5 · 0:00/0:10 h");
});

test("a blueprint still to clear asks for clearing once its materials are in", async ({ page }) => {
  // Reserving starts the clearing on a timer; hold the clock so it waits for the pause.
  await pausedClock(page);
  await page.goto("/?rules=quick");
  await action(page, /^Build menu/);
  // J8 covers raw rock at K8 and a tree, so it needs clearing.
  await hoverTile(page, "K9");
  await expect(page.locator("#plan-menu")).toHaveAttribute("data-origin", "J8");
  await action(page, /^Reserve and clear/);
  await action(page, /^Pause clearing/);
  await expect(progress(page, "J8")).toHaveAttribute(
    "data-text",
    "Stage 1/5 · 0/1 logs · 0/1 stone",
  );
  await deliverLogs(page, "J8");
  await deliverStone(page, "J8");
  await expect(progress(page, "J8")).toHaveAttribute("data-text", "Stage 1/5 · clear the site");
});

test("an outbuilding site shows its delivered stone and rises when finished", async ({ page }) => {
  // This test watches the animation, so it opts out of the suite's reduced motion.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await pausedClock(page);
  await page.goto("/?rules=quick");
  await action(page, /^Build menu/);
  await action(page, /^Well$/);
  await selectTile(page, "M11");
  const label = progress(page, "M11");
  await expect(label).toHaveAttribute("data-text", "0/4 stone");
  await walkTo(page, "K8");
  await action(page, /^Work rock with pickaxe/);
  await action(page, /^Pick up stone/);
  await walkTo(page, "M11");
  await action(page, /^Deliver to well/);
  await expect(label).toHaveAttribute("data-text", "2/4 stone");
  await walkTo(page, "K8");
  await action(page, /^Pick up stone/);
  await walkTo(page, "M11");
  await action(page, /^Deliver to well/);
  await expect(label).toHaveAttribute("data-text", "ready to build");
  await action(page, /^Finish well/);
  await expect(label).toHaveCount(0);
  await expect(terrain(page)).toHaveAttribute("data-effects", "rise");
  await page.clock.runFor(1000);
  await expect(terrain(page)).toHaveAttribute("data-effects", "");
});
