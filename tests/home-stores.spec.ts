import { expect, test } from "@playwright/test";
import { at, plotAt, standAt } from "./controls";
import {
  day,
  finishedCabin,
  finishedPantry,
  finishedWoodpile,
  openWinter,
  rest,
  setDay,
} from "./winter-route";

test("an autumn camp eats and drinks from the pantry and keeps its fire from the woodpile", async ({
  page,
}) => {
  await openWinter(page, ({ market: { homestead: home } }) => {
    standAt(home, "L11");
    home.tent = { pitched: at("L11"), campfire: { fuel: 1, lit: true } };
    Object.assign(plotAt(home, "L11").stock, { food: 0, water: 0 });
    finishedPantry(home, "K11", 1, 1);
    finishedWoodpile(home, "M11", 1);
  });
  const night = page.locator("#night");
  // The campfire's own piece and the woodpile's piece last two nights.
  await expect(night).toContainText(
    "Camp readiness · 1 prepared night · 1 meal · 1 drink · fuel for 2 nights this season.",
  );
  await rest(page);
  await expect(night).toContainText("You woke rested after a night by the fire.");
  await expect(night).toContainText("Pantry reserves · 0 meals · 0 drinks");
  await expect(night).toContainText("Covered woodpiles · 0 pieces");
});

test("a winter hearth draws its night's fuel from the covered woodpile", async ({ page }) => {
  await openWinter(page, ({ market: { homestead: home } }) => {
    setDay(home, day.winter);
    finishedCabin(home, 1, true);
    finishedPantry(home, "K11", 2, 2);
    finishedWoodpile(home, "M11", 2);
    standAt(home, "P9");
  });
  const night = page.locator("#night");
  await expect(night).not.toContainText("Before resting, light the hearth");
  await rest(page);
  await expect(night).not.toContainText("Last night was unheated");
  await expect(night).toContainText("Covered woodpiles · 1 piece");
  await rest(page);
  await expect(night).not.toContainText("Last night was unheated");
  await expect(night).toContainText("Covered woodpiles · 0 pieces");
});
