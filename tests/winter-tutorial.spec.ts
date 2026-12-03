import { expect, test } from "@playwright/test";
import {
  action,
  at,
  chooseBuilding,
  plotAt,
  rewriteHomestead,
  selectTile,
  standAt,
  walkTo,
} from "./controls";
import { day, finishedCabin, finishedPantry, openWinter, rest, setDay } from "./winter-route";

test("sow early, build while the bed grows and return when it needs attention", async ({
  page,
}) => {
  await openWinter(page, (save) => {
    save.campLearned = true;
  });
  const step = page.locator("#tutorial-step");
  const hint = page.locator("#tutorial-hint");
  await expect(step).toContainText("Buy turnip seed");
  await expect(hint).toContainText("P6");
  await walkTo(page, "P6");
  await action(page, /^Walk to town/);
  await action(page, /^Buy 1 turnip seed/);
  await action(page, /^Walk home/);
  await expect(step).toContainText("Prepare a bed");
  await action(page, /^Build menu/);
  await chooseBuilding(page, "Garden");
  await selectTile(page, "G6");
  await expect(step).toContainText("Sow turnips");
  await action(page, /^Sow turnip/);
  await expect(step).toContainText("Water your crop");
  await expect(hint).toContainText("G6");
  await walkTo(page, "G7");
  await action(page, /^Fill watering can at stream/);
  await walkTo(page, "G6");
  await action(page, /^Water crop/);
  await expect(step).toContainText("Reserve a site");
  await expect(hint).toContainText("3 turnip beds");
  await action(page, /^Build menu/);
  await chooseBuilding(page, "Cabin");
  await selectTile(page, "L5");
  await expect(step).toContainText("Stage 1 of 5");
  await expect(step).toContainText("Set footings and sills");
  await rewriteHomestead(page, (home) => {
    setDay(home, 10);
    plotAt(home, "G6").site = {
      kind: "Garden",
      crop: { variety: "turnip", days: 7, moist: 0, watered: false },
    };
  });
  await expect(step).toContainText("Water your crop");
  await rewriteHomestead(page, (home) => {
    setDay(home, 47);
    plotAt(home, "G6").site = {
      kind: "Garden",
      crop: { variety: "turnip", days: 45, moist: 0, watered: false },
    };
  });
  await expect(step).toContainText("Harvest your crop");
  await walkTo(page, "G6");
  await action(page, /^Harvest turnip/);
  await expect(step).toContainText("Stage 1 of 5");
});

test("skip late sowing and count only stored meals and drinking water", async ({ page }) => {
  await openWinter(page, (save) => {
    save.campLearned = true;
    setDay(save.market.homestead, 7);
  });
  const step = page.locator("#tutorial-step");
  await expect(step).toContainText("Reserve a site");
  await rewriteHomestead(page, (home) => finishedCabin(home));
  await expect(step).toContainText("Build a pantry");
  await rewriteHomestead(page, (home) => {
    finishedPantry(home, "F6", 20, 19);
    standAt(home, "F6");
    home.load.water = 2;
  });
  await expect(step).toContainText("19/21 drinks");
  await action(page, /^Store drinking water/);
  await expect(step).toContainText("20/21 meals");
  await rewriteHomestead(page, (home) => {
    home.load.food = 1;
  });
  await action(page, /^Store harvest/);
  await expect(step).toContainText("Light the cabin fire");
});

test("the cold spell costs extra fuel, and readiness follows the player and the save", async ({
  page,
}) => {
  await openWinter(page, (save) => {
    const home = save.market.homestead;
    setDay(home, day.coldSpell);
    finishedCabin(home, 3, true);
    finishedPantry(home, "F6", 3, 3);
    standAt(home, "K4");
    home.load.firewood = 1;
  });
  const step = page.locator("#tutorial-step");
  await expect(step).toContainText("2/3 nights heated");
  await action(page, /^Add firewood/);
  await expect(step).toContainText("Tutorial complete");
  await walkTo(page, "K3");
  await expect(step).toContainText("Return to the cabin");
  await walkTo(page, "K4");
  await action(page, /^Save First winter/);
  await page.reload();
  await expect(step).toContainText("Tutorial complete");
  await rest(page);
  await rest(page);
  await rest(page);
  await expect(page.getByRole("heading", { name: "Spring thaw" })).toBeVisible();
  await expect(page.locator("#camp-tutorial")).toBeHidden();
});

test("autumn readiness accounts for rain loss and nights before winter", async ({ page }) => {
  await openWinter(page, (save) => {
    const home = save.market.homestead;
    setDay(home, day.rain);
    standAt(home, "K4");
    finishedCabin(home, 1, true);
    finishedPantry(home, "F6", 21, 21);
    home.storage = at("G6");
    // 37 nights and one extra cold-spell piece. Rain spoils one exposed piece.
    plotAt(home, "G6").stock.firewood = 37;
  });
  const step = page.locator("#tutorial-step");
  await expect(step).toContainText("36/37 nights heated");
  await rewriteHomestead(page, (home) => {
    plotAt(home, "G6").stock.firewood++;
  });
  await expect(step).toContainText("Tutorial complete");
});

test("a stocked pantry skips sowing and an unlit hearth still needs attention", async ({
  page,
}) => {
  await openWinter(page, (save) => {
    const home = save.market.homestead;
    finishedCabin(home, 80, false);
    finishedPantry(home, "F6", 21, 21);
    standAt(home, "K4");
  });
  const step = page.locator("#tutorial-step");
  await expect(step).toContainText("Light the cabin fire");
  await action(page, /^Light hearth/);
  await expect(step).toContainText("Tutorial complete");
});
