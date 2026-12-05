import { expect, test } from "@playwright/test";
import { action, at, cabinRecord, plotAt, walkTo } from "./controls";
import { day, finishedPantry, openWinter, rest, setDay, spendDaylight } from "./winter-route";

test("foraging stocks the sleeping place and carried food feeds a night away", async ({ page }) => {
  await openWinter(page);
  const notes = page.locator("#inspect");
  const dawn = page.locator("#night");
  await expect(notes).toContainText("On the ground · 2 food");
  await spendDaylight(page, /^Forage for food/, 60);
  await action(page, /^Pitch tent/);
  await expect(page.getByRole("button", { name: /^Forage for food/ })).toHaveCount(0);
  await rest(page);
  await expect(notes).toContainText("On the ground · 5 food");
  await action(page, /^Pick up food/);
  await walkTo(page, "M11");
  await rest(page);
  await expect(page.locator("#load")).toContainText("1 food");
  await rest(page);
  await expect(page.locator("#load")).toContainText("Empty");
  await rest(page);
  await expect(dawn).toContainText("missed a meal");
  await expect(dawn).toContainText("an hour late");
  await action(page, /^Save First winter/);
  await page.reload();
  await expect(dawn).toContainText("missed a meal");
  await walkTo(page, "L11");
  await expect(notes).toContainText("On the ground · 3 food");
  await rest(page);
  await expect(notes).toContainText("On the ground · 2 food");
  await expect(dawn).not.toContainText("missed a meal");
});

test("foraging follows the land available around camp", async ({ page }) => {
  await openWinter(page, ({ market: { homestead } }) => {
    homestead.cabins = [cabinRecord(0)];
    homestead.storage = at("M11");
    finishedPantry(homestead);
  });
  const forage = page.getByRole("button", { name: /^Forage for food/ });
  await action(page, /^Pitch tent/);
  await expect(forage).toHaveCount(0);
  await action(page, /^Strike tent/);
  await expect(forage).toBeEnabled();
  for (const tile of ["K11", "M11", "Q10", "U11", "N12"]) {
    await walkTo(page, tile);
    await expect(forage, tile).toHaveCount(0);
  }
  await walkTo(page, "I9");
  await expect(forage).toBeEnabled();
});

test("foraging ends at the first winter dawn", async ({ page }) => {
  await openWinter(page, ({ market: { homestead } }) => setDay(homestead, day.winter - 1));
  const forage = page.getByRole("button", { name: /^Forage for food/ });
  await expect(forage).toBeEnabled();
  await rest(page);
  await expect(forage).toHaveCount(0);
});

test("missing only a meal costs an hour and food restores a full morning", async ({ page }) => {
  await openWinter(page, ({ market: { homestead } }) => {
    homestead.tent = { pitched: at("L11"), campfire: { fuel: 2, lit: true } };
    const supplies = plotAt(homestead, "L11").stock;
    supplies.food = 0;
    supplies.water = 2;
  });
  await rest(page);
  await expect(page.locator("#night")).toContainText("missed a meal");
  await expect(page.locator("#clock")).toHaveText("10h 05m");
  await walkTo(page, "M11");
  await spendDaylight(page, /^Forage for food/, 60);
  await action(page, /^Pick up food/);
  await walkTo(page, "L11");
  await rest(page);
  await expect(page.locator("#night")).toContainText("woke rested");
  await expect(page.locator("#clock")).toHaveText("11h 03m");
});

test("each mushroom patch regrows independently three dawns after picking", async ({ page }) => {
  await openWinter(page);
  const forage = page.getByRole("button", { name: /^Forage for food/ });
  await walkTo(page, "L10");
  await expect(forage).toHaveCount(0);
  await walkTo(page, "L11");
  await forage.click();
  await action(page, /^Save First winter/);
  await page.reload();
  await expect(page.locator("#inspect")).toContainText("Regrows in 3 days");
  await expect(forage).toHaveCount(0);
  await walkTo(page, "M11");
  await expect(forage).toBeEnabled();
  await walkTo(page, "L11");
  await rest(page);
  await rest(page);
  await expect(forage).toHaveCount(0);
  await rest(page);
  await expect(forage).toBeEnabled();
});
