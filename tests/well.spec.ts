import { chromium, expect, test } from "@playwright/test";
import {
  openLegacyHarvest,
  action,
  cabinRecord,
  clickTile,
  objects,
  setCamera,
  startFromSave,
  chooseBuilding,
  hoverTile,
  selectTile,
  walkTo,
} from "./controls";

test("finish a well after reopening with two of its four stone delivered", async ({
  baseURL,
}, testInfo) => {
  const launch = () =>
    chromium.launchPersistentContext(testInfo.outputPath("settler"), { baseURL });
  let context = await launch();
  try {
    let page = context.pages()[0];
    await openLegacyHarvest(page, "/?scenario=harvest&rules=quick");
    await action(page, /^Build menu/);
    await expect(page.getByRole("button", { name: "Well", exact: true })).toBeVisible();
    await chooseBuilding(page, "Well");
    await hoverTile(page, "H6");
    await expect(page.locator("#plan-menu")).toContainText(
      "Delivered · 0 stone · Outstanding · 4 stone",
    );
    await selectTile(page, "H6");
    await walkTo(page, "F3");
    await action(page, /^Work rock with pickaxe/);
    await action(page, /^Pick up stone/);
    await walkTo(page, "H6");
    await action(page, /^Deliver to well/);
    await expect(page.getByRole("button", { name: /^Fill watering can at well/ })).toHaveCount(0);
    await action(page, /^Save spring day/);
    await context.close();
    context = await launch();
    page = context.pages()[0];
    await page.goto("/?scenario=harvest&rules=quick");
    await expect(page.locator("#inspect")).toContainText("Delivered · 2 stone");
    await expect(page.locator("#inspect")).toContainText("Outstanding · 2 stone");
    await walkTo(page, "F3");
    await expect(page.locator("#inspect")).toContainText("2 stone");
    await action(page, /^Pick up stone/);
    await walkTo(page, "H6");
    await action(page, /^Deliver to well/);
    await action(page, /^Finish well/);
    await action(page, /^Fill watering can at well/);
    await expect(page.locator("#load")).toContainText("Watering can · 1 measure");
    await selectTile(page, "G6");
    await expect(page.getByRole("button", { name: /^Walk here/ })).toHaveText("Walk here · 2 min");
  } finally {
    await context.close();
  }
});

test("a settler with a finished cabin and an exhausted clearing can haul forest stone for a well", async ({
  page,
}) => {
  await startFromSave(
    page,
    "harvest",
    (home) => {
      home.plots = home.plots.slice(0, 16 * 9);
      home.cabins = [cabinRecord(5)];
      for (const plot of home.plots) {
        delete plot.rawStone;
        delete plot.looseStone;
        plot.stock.stone = 0;
      }
    },
    "/?scenario=harvest&rules=quick",
  );
  await expect.poll(() => objects(page)).toContain("K4 cabin south stage 5");
  await action(page, /^Build menu/);
  await chooseBuilding(page, "Well");
  await selectTile(page, "H6");
  await setCamera(page, { x: -3, z: -3, pitch: 1.45, distance: 8 });
  await clickTile(page, "Forest B2");
  await expect(page.locator("#tile-title")).toHaveText("Forest floor");
  await expect(page.locator("#inspect")).toContainText("On the ground · 2 stone");
  await action(page, /^Walk here · 19 min$/);
  await action(page, /^Pick up stone/);
  await action(page, /^Save spring day/);
  await page.reload();
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "Forest B2");
  await expect(page.locator("#load")).toContainText("2 stone");
  await expect(page.locator("#inspect")).not.toContainText("On the ground");
  await selectTile(page, "H6");
  await action(page, /^Walk here · 40 min$/);
  await action(page, /^Deliver to well/);
  await walkTo(page, "Forest V3");
  await action(page, /^Pick up stone/);
  await walkTo(page, "H6");
  await action(page, /^Deliver to well/);
  await action(page, /^Finish well/);
  await action(page, /^Fill watering can at well/);
  await expect(page.locator("#load")).toContainText("Watering can · 1 measure");
  await action(page, /^Set down watering can/);
  await walkTo(page, "Forest L1");
  await action(page, /^Pick up logs/);
  await selectTile(page, "H6");
  await action(page, /^Walk here · 33 min$/);
  await action(page, /^Set down log/);
  await expect(page.locator("#inspect")).toContainText("On the ground · 1 log");
});
