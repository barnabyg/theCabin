import { chromium, expect, test } from "@playwright/test";
import {
  finishDeliveredCabin,
  action,
  fellTree,
  reserveOpen,
  selectTile,
  walkTo,
  chooseBuilding,
} from "./controls";

test("autumn rain spoils loose fuel while covered firewood survives reopening and feeds the hearth", async ({
  baseURL,
}, info) => {
  const launch = () => chromium.launchPersistentContext(info.outputPath("woodpile"), { baseURL });
  let context = await launch();
  try {
    let page = context.pages()[0];
    await page.goto("/?scenario=winter");
    await reserveOpen(page);
    await action(page, /^Build menu/);
    await expect(page.getByRole("button", { name: "Covered woodpile", exact: true })).toBeVisible();
    await chooseBuilding(page, "Covered woodpile");
    await selectTile(page, "D4");
    await expect(page.getByRole("button", { name: /^Reserve covered woodpile/ })).toBeDisabled();
    await expect(page.getByRole("button", { name: "D4", exact: true })).toHaveAccessibleDescription(
      "Tree blocks this footprint",
    );
    await selectTile(page, "H6");
    await walkTo(page, "D4");
    await fellTree(page);
    for (let log = 0; log < 2; log++) {
      await walkTo(page, "D4");
      await action(page, /^Pick up logs/);
      await walkTo(page, "H6");
      await action(page, /^Deliver to covered woodpile/);
    }
    await expect(page.locator("#inspect")).toContainText("Delivered · 2 logs");
    await expect(page.getByRole("button", { name: /^Store firewood/ })).toHaveCount(0);
    await action(page, /^Finish covered woodpile/);
    // Both of D4's logs went into the woodpile, so the firewood comes from B5.
    await walkTo(page, "B5");
    await fellTree(page);
    await action(page, /^Split 2 logs/);
    await action(page, /^Pick up firewood/);
    await walkTo(page, "H6");
    await action(page, /^Store firewood/);
    await expect(page.locator("#load")).toContainText("Empty");
    await expect(page.locator("#inspect")).toContainText("2 pieces · 2 ordinary nights");
    // The cabin waits for the next day, and its four logs come from two trees.
    await action(page, /^Rest until tomorrow/);
    for (const tree of ["C4", "J2"]) {
      await walkTo(page, tree);
      await fellTree(page);
    }
    for (const [tile, pickup] of [
      ["C4", /^Pick up logs/],
      ["C4", /^Pick up logs/],
      ["J2", /^Pick up logs/],
      ["J2", /^Pick up logs/],
      ["E5", /^Pick up stone/],
    ] as const) {
      await walkTo(page, tile);
      if (tile === "E5") await action(page, /^Work rock/);
      await action(page, pickup);
      await walkTo(page, "K4");
      await action(page, /^Deliver materials/);
    }
    await finishDeliveredCabin(page);
    for (let day = 2; day < 6; day++) await action(page, /^Rest until tomorrow/);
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
    await action(page, /^Rest until tomorrow/);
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
    await action(page, /^Rest until tomorrow/);
    await selectTile(page, "H6");
    await expect(page.locator("#inspect")).toContainText("1 piece · 1 ordinary night");
    await expect(page.locator("#night")).toContainText("2 firewood tonight (1 extra)");
    await expect(page.locator("#night")).toContainText("In hearths · 0 firewood.");
  } finally {
    await context.close();
  }
});
