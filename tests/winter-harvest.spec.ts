import { readFileSync } from "node:fs";
import { chromium, expect, type Page, test } from "@playwright/test";
import { action, look, selectTile, walkTo } from "./controls";
import { buildHomestead, rest, stockForWinter } from "./winter-route";

// The harvest route through the first winter, cut at saved games so the parts run in
// parallel. Each fixture is the save the part before it makes.

/** Open the first winter from a save, through the Resume link. */
async function resume(page: Page, fixture: string) {
  const value = readFileSync(`tests/fixtures/${fixture}.json`, "utf8");
  await page.goto("/");
  await page.evaluate((v) => localStorage.setItem("the-cabin.first-winter", v), value);
  await page.goto("/");
  await page.getByRole("link", { name: "Resume First winter" }).click();
  await expect(page.locator("#scenario-title")).toHaveText("First winter");
}
const shown = (page: Page) =>
  Promise.all(
    ["#clock", "#calendar", "#inspect", "#night"].map((id) => page.locator(id).textContent()),
  );

test("grow squash, build the pantry and cabin, and reopen the saved fourth day", async ({
  baseURL,
}, info) => {
  const launch = () => chromium.launchPersistentContext(info.outputPath("winter"), { baseURL });
  let browser = await launch();
  try {
    let page = browser.pages()[0];
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "One cold night" })).toBeVisible();
    await page.getByRole("link", { name: "First winter" }).click();
    // Wait for the new page so the next click does not land on the old one.
    await expect(page.locator("#objective")).toContainText("thaw");
    await buildHomestead(page);
    await expect(page.locator("#calendar")).toContainText("Day 4");
    const before = await shown(page);
    await action(page, /^Save First winter/);
    await browser.close();
    browser = await launch();
    page = browser.pages()[0];
    await page.goto("/");
    await page.getByRole("link", { name: "Resume First winter" }).click();
    for (const [i, id] of ["#clock", "#calendar", "#inspect", "#night"].entries())
      await expect(page.locator(id)).toHaveText(before[i] ?? "");
  } finally {
    await browser.close();
  }
});

test("stock the cabin and pantry, then light the hearth for the cold spell", async ({ page }) => {
  await resume(page, "winter-day4-cabin-pantry");
  await stockForWinter(page);
  await expect(page.locator("#clock")).toHaveText("9h 22m");
  await rest(page);
  await expect(page.locator("#night")).toContainText("Cold spell");
  await expect(page.locator("#night")).toContainText("2 firewood");
  await expect(page.locator("#night")).toContainText("unheated");
  await action(page, /^Light hearth/);
  await expect(page.locator("#inspect")).toContainText("Lit");
});

test("recover through the cold spell, reach thaw and start afresh", async ({ page }) => {
  await resume(page, "winter-cold-spell-lit");
  await expect(page.locator("#night")).toContainText("Cold spell");
  await rest(page);
  await expect(page.locator("#inspect")).toContainText("3 firewood · Lit");
  await rest(page);
  const winterSound = await page.locator("audio").getAttribute("src");
  await rest(page);
  await expect(page.getByRole("heading", { name: "Spring thaw" })).toBeVisible();
  await expect.poll(async () => (await look(page)).season).toBe("Thaw");
  const audio = page.locator("audio");
  await expect(audio).not.toHaveAttribute("src", winterSound ?? "");
  await expect
    .poll(() =>
      audio.evaluate((player) => player instanceof HTMLAudioElement && player.currentTime > 0),
    )
    .toBe(true);
  await action(page, /^Start a fresh First winter/);
  await expect(page.locator("#calendar")).toContainText("Spring · Day 1");
  await expect(page.locator("#purse")).toHaveText("4 coins");
  await expect(page.locator("#clock")).toHaveText("13h 13m");
  await expect(page.locator("#load")).toHaveText("Empty (0/2)");
  await expect(page.locator("#seeds")).toHaveText("0 turnip · 0 squash");
  await expect(page.locator("#night")).toContainText("0 meals · 0 drinks");
  await expect(page.locator("#night")).toContainText("In hearths · 0 firewood");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "G6");
  await expect(page.locator("#inspect")).not.toContainText("Garden");
  await selectTile(page, "D4");
  await expect(page.locator("#inspect")).toContainText("Tree");
  await selectTile(page, "E5");
  await expect(page.locator("#inspect")).toContainText("Raw rock · Yields 2 stone");
  await selectTile(page, "F6");
  await expect(page.locator("#inspect")).not.toContainText("Pantry");
  await selectTile(page, "K4");
  await expect(page.locator("#inspect")).not.toContainText("Hearth");
  await page.goto("/");
  await expect(page.getByRole("link", { name: "First winter", exact: true })).toBeVisible();
});

test("two unheated nights force a retreat despite sufficient food and water", async ({ page }) => {
  await resume(page, "winter-day7-one-firewood");
  await walkTo(page, "K4");
  await action(page, /^Light hearth/);
  await rest(page);
  await expect(page.locator("#inspect")).toContainText("0 firewood · Unlit");
  await rest(page);
  await expect(page.locator("#night")).toContainText("unheated");
  await rest(page);
  await expect(page.getByRole("heading", { name: "Retreat to town" })).toBeVisible();
  await expect(page.locator("#night")).toContainText("cold");
});
