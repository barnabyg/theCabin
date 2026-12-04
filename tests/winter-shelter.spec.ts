import { expect, test } from "@playwright/test";
import { action, at, chooseBuilding, pausedClock, plotAt, pointDoorAt, standAt } from "./controls";
import {
  day,
  finishedCabin,
  finishedPantry,
  openWinter,
  rest,
  restWeek,
  setDay,
} from "./winter-route";

test("a lit hearth draws on marked storage through the cold spell and stops when it runs out", async ({
  page,
}) => {
  await openWinter(page, ({ market: { homestead } }) => {
    setDay(homestead, day.coldSpell);
    standAt(homestead, "P9");
    finishedCabin(homestead, 1);
    finishedPantry(homestead, "K11", 4, 4);
    homestead.storage = at("M11");
    plotAt(homestead, "M11").stock.firewood = 2;
    plotAt(homestead, "L11").stock.firewood = 4;
  });
  await restWeek(page);
  await expect(page.locator("#message")).toContainText("Not resting · Cold night ahead");
  await expect(page.locator("#night")).toContainText("Storage area · 2 firewood");
  await action(page, /^Light hearth/);
  await expect(page.locator("#night")).not.toContainText("Before resting");
  await expect(page.locator("#night")).toContainText("2 prepared nights");
  await expect(page.locator("#night")).toContainText("Fuel runs out first");
  await rest(page);
  await expect(page.locator("#night")).toContainText("Storage area · 0 firewood");
  await expect(page.locator("#inspect")).toContainText("Hearth · 1 firewood · Lit");
  await action(page, /^Save First winter/);
  await page.reload();
  await restWeek(page);
  await expect(page.locator("#calendar")).toContainText(`Day ${day.last}`);
  await expect(page.locator("#message")).toContainText("Cold night ahead");
  await expect(page.locator("#inspect")).toContainText("Hearth · 0 firewood · Unlit");
});

test("two lit fires share stored firewood with the occupied cabin first", async ({ page }) => {
  await openWinter(page, ({ market: { homestead } }) => {
    setDay(homestead, day.coldSpell);
    standAt(homestead, "P9");
    finishedCabin(homestead, 1, true);
    finishedPantry(homestead, "K11", 4, 4);
    homestead.tent = { pitched: at("L11"), campfire: { fuel: 1, lit: true } };
    homestead.storage = at("M11");
    plotAt(homestead, "M11").stock.firewood = 1;
  });
  await expect(page.locator("#night")).toContainText("1 prepared night");
  await restWeek(page);
  await expect(page.locator("#calendar")).toContainText(`Day ${day.coldSpell + 1}`);
  await expect(page.locator("#night")).not.toContainText("Last night was unheated");
  await expect(page.locator("#night")).toContainText("Storage area · 0 firewood");
  await expect(page.locator("#inspect")).toContainText("Hearth · 0 firewood · Unlit");
});

for (const site of ["open ground", "wooded ground"]) {
  test(`a new First winter player can try sites and reserve a realistic cabin on the ${site}`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator("#objective")).toContainText("thaw");
    await action(page, /^Build menu$/);
    await chooseBuilding(page, "Cabin");
    // First winter builds to the lone-settler recipe.
    await expect(
      page.locator("#build-bar").getByRole("button", { name: "Cabin", exact: true }),
    ).toContainText("Recipe · 40 logs, 20 stone · 267 h");
    const menu = page.locator("#plan-menu");
    await expect(menu).toContainText("Point where the cabin door should stand.");
    await pointDoorAt(page, "J10");
    await expect(menu).toHaveAttribute("data-blocked", /I9 · Tree/);
    await expect(menu).toHaveAttribute("data-blocked", /J10 · Raw rock/);
    const tree = page.getByRole("button", { name: "I9", exact: true });
    await expect(tree).toHaveAccessibleDescription("Tree blocks this footprint");
    await expect(page.getByRole("button", { name: "Reserve footprint" })).toBeDisabled();
    await expect(page.locator("#clock")).toHaveText("11h 08m");
    await expect(page.locator("#load")).toHaveText("Empty (0/2)");
    await expect(page.locator("#purse")).toHaveText("4 coins");
    if (site === "wooded ground") {
      // Hold the order between explicit ticks so it cannot finish during the Pause click.
      await pausedClock(page);
      await action(page, /^Reserve and clear$/);
      // Clearing the trees and rock is a work order of many hours.
      await expect(page.locator("#haul")).toBeVisible();
      await page.clock.runFor(3000);
      await action(page, /^Pause/);
      await expect(page.locator("#haul-summary")).toContainText("Paused");
    } else {
      await pointDoorAt(page, "Q10");
      await expect(menu).toContainText("Footprint clear");
      await action(page, /^Reserve footprint$/);
      await expect(page.locator("#cabin-guide")).toContainText("Cabin · ");
      await expect(page.locator("#cabin-stage")).toHaveAttribute("data-origin", "P9");
      await expect(page.locator('.scene-labels .site-progress[data-site="P9"]')).toHaveAttribute(
        "data-text",
        "Stage 1/5 · 0/4 logs · 0/6 stone",
      );
    }
  });
}

test("wintering in the tent without a cabin ends in the cold retreat", async ({ page }) => {
  const camp = at("M11");
  await openWinter(page, ({ market }) => {
    const home = market.homestead;
    setDay(home, day.winter);
    finishedPantry(home, "K11", 10, 10);
    Object.assign(home, {
      position: camp,
      selected: camp,
      tent: { pitched: camp, campfire: { fuel: 6, lit: true } },
    });
  });
  await expect(page.locator("#calendar")).toContainText(`Winter · Day ${day.winter}`);
  await expect(page.locator("#clock-date")).toHaveText("1 December 1750");
  await expect(page.locator("#night")).toContainText("The tent loses warmth on a winter night");
  // A week's rest will not sleep through a night that would leave the settler cold.
  await restWeek(page);
  await expect(page.locator("#message")).toHaveText(/^Not resting · Cold night ahead/);
  await expect(page.locator("#calendar")).toContainText(`Day ${day.winter}`);
  await rest(page);
  await expect(page.locator("#inspect")).toContainText("Campfire · 5 firewood · Lit");
  await expect(page.locator("#night")).toContainText("Last night was unheated");
  await rest(page);
  await expect(page.getByRole("heading", { name: "Retreat to town" })).toBeVisible();
  await expect(page.locator("#night")).toContainText("Two unheated nights");
});
