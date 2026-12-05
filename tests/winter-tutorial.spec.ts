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

test("the camp lesson shows the deadline and credits meals already stored", async ({ page }) => {
  await page.goto("/");
  const planting = page.locator("#tutorial-planting");
  await page.locator("#planting-summary").click();
  await expect(page.locator("#planting-care")).toBeVisible();
  await expect(planting).toContainText("3 beds yield 24");
  await rewriteHomestead(page, (home) => finishedPantry(home, "K11", 5));
  await expect(planting).toContainText("Turnip beds 0/2");
  await rewriteHomestead(page, (home) => finishedPantry(home, "K11", 21));
  await expect(planting).toBeHidden();
});

test("sow early, build while the bed grows and return when it needs attention", async ({
  page,
}) => {
  await openWinter(page, (save) => {
    save.campLearned = true;
  });
  const step = page.locator("#tutorial-step");
  const hint = page.locator("#tutorial-hint");
  await expect(step).toContainText("Buy turnip seed");
  const planting = page.locator("#tutorial-planting");
  await expect(planting).toContainText("Turnip beds 0/3");
  await expect(planting).toContainText("Sow and water by 16 October");
  await expect(planting).toContainText("Winter takes 21 meals");
  await expect(hint).toContainText("U11");
  await walkTo(page, "U11");
  await action(page, /^Walk to town/);
  await action(page, /^Buy 1 turnip seed/);
  await action(page, /^Walk home/);
  await expect(step).toContainText("Prepare a bed");
  await action(page, /^Build menu/);
  await chooseBuilding(page, "Garden");
  await selectTile(page, "L11");
  await expect(step).toContainText("Sow turnips");
  await action(page, /^Sow turnip/);
  await expect(step).toContainText("Water your crop");
  await expect(hint).toContainText("L11");
  await walkTo(page, "L12");
  await action(page, /^Fill watering can at stream/);
  await walkTo(page, "L11");
  await action(page, /^Water crop/);
  await expect(step).toContainText("Earn seed money");
  await expect(planting).toContainText("Turnip beds 1/3");
  await expect(hint).toContainText(
    /animal pelt.*trapline.*N12.*once a day.*U11.*Walk to town.*Sell 1 fur/,
  );
  await rewriteHomestead(page, (home) => {
    setDay(home, 6);
    for (const tile of ["M11", "N11"])
      plotAt(home, tile).site = {
        kind: "Garden",
        crop: { variety: "turnip", days: 0, moist: 7, watered: true },
      };
  });
  await expect(planting).toContainText("Turnip beds 3/3");
  await expect(step).toContainText("Cabin · Reserve a site");
  await action(page, /^Build menu/);
  await chooseBuilding(page, "Cabin");
  await selectTile(page, "Q10");
  await expect(step).toContainText("Stage 1 of 5");
  await expect(step).toContainText("Set footings and sills");
  await rewriteHomestead(page, (home) => {
    setDay(home, 10);
    plotAt(home, "L11").site = {
      kind: "Garden",
      crop: { variety: "turnip", days: 7, moist: 0, watered: false },
    };
  });
  await expect(step).toContainText("Water your crop");
  await rewriteHomestead(page, (home) => {
    setDay(home, 47);
    plotAt(home, "L11").site = {
      kind: "Garden",
      crop: { variety: "turnip", days: 45, moist: 0, watered: false },
    };
  });
  await expect(step).toContainText("Harvest your crop");
  await walkTo(page, "L11");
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
  await expect(page.locator("#tutorial-planting")).toContainText(
    "16 October sowing deadline has passed",
  );
  await rewriteHomestead(page, (home) => finishedCabin(home));
  await expect(step).toContainText("Build a pantry");
  await rewriteHomestead(page, (home) => {
    finishedPantry(home, "K11", 20, 19);
    standAt(home, "K11");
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
    finishedPantry(home, "K11", 3, 3);
    standAt(home, "P9");
    home.load.firewood = 1;
  });
  const step = page.locator("#tutorial-step");
  await expect(step).toContainText("2/3 nights heated");
  await action(page, /^Add firewood/);
  await expect(step).toContainText("Tutorial complete");
  await walkTo(page, "P8");
  await expect(step).toContainText("Return to the cabin");
  await walkTo(page, "P9");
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
    standAt(home, "P9");
    finishedCabin(home, 1, true);
    finishedPantry(home, "K11", 21, 21);
    home.storage = at("L11");
    // 37 nights and one extra cold-spell piece. Rain spoils one exposed piece.
    plotAt(home, "L11").stock.firewood = 37;
  });
  const step = page.locator("#tutorial-step");
  await expect(step).toContainText("36/37 nights heated");
  await rewriteHomestead(page, (home) => {
    plotAt(home, "L11").stock.firewood++;
  });
  await expect(step).toContainText("Tutorial complete");
});

test("a stocked pantry skips sowing and an unlit hearth still needs attention", async ({
  page,
}) => {
  await openWinter(page, (save) => {
    const home = save.market.homestead;
    finishedCabin(home, 80, false);
    finishedPantry(home, "K11", 21, 21);
    standAt(home, "P9");
  });
  const step = page.locator("#tutorial-step");
  await expect(step).toContainText("Light the cabin fire");
  await action(page, /^Light hearth/);
  await expect(step).toContainText("Tutorial complete");
});
