import { chromium, expect, test } from "@playwright/test";
import { action, chooseBuilding, selectTile, walkTo } from "./controls";
import {
  day,
  editSave,
  finishedCabin,
  finishedWoodpile,
  openWinter,
  plotAt,
  rest,
  setDay,
  standAt,
} from "./winter-route";

test("autumn rain spoils loose fuel while covered firewood survives reopening and feeds the hearth", async ({
  baseURL,
}, info) => {
  const launch = () => chromium.launchPersistentContext(info.outputPath("woodpile"), { baseURL });
  let context = await launch();
  try {
    let page = context.pages()[0];
    await openWinter(page);
    await action(page, /^Build menu/);
    await expect(page.getByRole("button", { name: "Covered woodpile", exact: true })).toBeVisible();
    await chooseBuilding(page, "Covered woodpile");
    await selectTile(page, "D4");
    await expect(page.getByRole("button", { name: /^Reserve covered woodpile/ })).toBeDisabled();
    await expect(page.getByRole("button", { name: "D4", exact: true })).toHaveAccessibleDescription(
      "Tree blocks this footprint",
    );
    await selectTile(page, "H6");
    // First winter builds the realistic woodpile: three logs and about eight hours.
    await expect(page.locator("#inspect")).toContainText("Outstanding · 3 logs");
    await expect(page.locator("#inspect")).toContainText("Work · 0:00/8:15 h");
    await expect(page.getByRole("button", { name: /^Store firewood/ })).toHaveCount(0);

    // Weeks later: the woodpile is finished and holds two pieces, the cabin is up, and four
    // loose pieces lie split beside the stump at B5, the day before the rain.
    await editSave(page, ({ market }) => {
      const home = market.homestead;
      setDay(home, day.rain - 1);
      finishedWoodpile(home, "H6", 2);
      finishedCabin(home);
      const loose = plotAt(home, "B5");
      loose.timber = "Stump";
      loose.stock.firewood = 4;
      standAt(home, "H6");
    });
    await expect(page.locator("#night")).toContainText(
      "Rain forecast for 15 November · One piece of firewood in each outdoor ground stack will spoil.",
    );
    await rest(page);
    await expect(page.locator("#night")).toContainText("Rain tonight");
    await selectTile(page, "B5");
    await expect(page.locator("#inspect")).toContainText("4 firewood");
    await action(page, /^Save First winter/);
    await context.close();
    context = await launch();
    page = context.pages()[0];
    await page.goto("/");
    await page.getByRole("link", { name: "Resume First winter" }).click();
    await expect(page.locator("#night")).toContainText("Rain tonight");
    await rest(page);
    await expect(page.locator("#inspect")).toContainText("3 firewood");
    await walkTo(page, "H6");
    await expect(page.locator("#inspect")).toContainText("2 pieces · 2 ordinary nights");
    await action(page, /^Withdraw 1 firewood/);
    await expect(page.locator("#inspect")).toContainText("1 piece · 1 ordinary night");
    await expect(page.locator("#load")).toContainText("1 firewood");
    await expect(page.locator("#night")).toContainText(
      "Covered woodpiles · 1 piece · 1 ordinary night. In hearths · 0 firewood.",
    );
    await walkTo(page, "K4");
    await action(page, /^Add firewood/);
    await action(page, /^Light hearth/);
    await expect(page.locator("#inspect")).toContainText("Hearth · 1 firewood · Lit");
    await expect(page.locator("#load")).toContainText("Empty");
    await expect(page.locator("#night")).toContainText(
      "Covered woodpiles · 1 piece · 1 ordinary night. In hearths · 1 firewood.",
    );
  } finally {
    await context.close();
  }
});
