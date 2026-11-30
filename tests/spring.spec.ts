import { chromium, expect, test } from "@playwright/test";
import { action, chooseBuilding, selectTile, walkTo } from "./controls";

test("restart after frost when browser storage is disabled", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("Storage disabled", "SecurityError");
      },
    });
  });
  await page.goto("/?scenario=harvest&rules=quick");
  for (let i = 0; i < 6; i++) await action(page, /^Rest until tomorrow/);
  await action(page, /^Start a fresh spring/);
  await expect(page.locator("#calendar")).toContainText("Day 1");
});

test("resume First harvest on the same day with the load and the well's work intact", async ({
  baseURL,
}, testInfo) => {
  const profile = testInfo.outputPath("player");
  const launch = () => chromium.launchPersistentContext(profile, { baseURL });
  let context = await launch();
  try {
    let page = context.pages()[0];
    await page.goto("/");
    await page.getByRole("link", { name: "First harvest" }).click();
    await expect(page.getByRole("heading", { name: "First harvest" })).toBeVisible();
    await expect(page.locator("#seeds")).toContainText("2 turnip");
    await expect(page.locator("#night")).toContainText(
      "Well · Unfinished · Pantry · Unfinished · Stored · 0 portions",
    );
    // A fresh First harvest builds its well to the realistic recipe.
    await action(page, /^Build menu/);
    await chooseBuilding(page, "Well");
    await selectTile(page, "H6");
    for (let load = 0; load < 2; load++) {
      await walkTo(page, "F3");
      if (!load) await action(page, /^Work rock with pickaxe/);
      await action(page, /^Pick up stone/);
      await walkTo(page, "H6");
      await action(page, /^Deliver to well/);
    }
    await action(page, /^Build well · Work 1 h · 60 min$/);
    await action(page, /^Rest until tomorrow/);
    await walkTo(page, "E5");
    await action(page, /^Work rock with pickaxe/);
    await action(page, /^Pick up stone/);
    const clock = (await page.locator("#clock").textContent()) ?? "";
    await action(page, /^Save spring day/);
    await context.close();
    context = await launch();
    page = context.pages()[0];
    await page.goto("/");
    await page.getByRole("link", { name: "Resume First harvest" }).click();
    await expect(page.locator("#calendar")).toContainText("Day 2");
    await expect(page.locator("#clock")).toHaveText(clock);
    await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "E5");
    await expect(page.locator("#inspect")).toContainText("Settler is here");
    await expect(page.locator("#load")).toContainText("2 stone");
    await selectTile(page, "H6");
    await expect(page.locator("#inspect")).toContainText("Work · 1:00/33:00 h");
    for (let day = 2; day <= 6; day++) await action(page, /^Rest until tomorrow/);
    await expect(page.getByText(/Frost arrived with no harvest in the pantry/)).toBeVisible();
    await expect(page.locator("#night")).toContainText("The pantry was unfinished at frost.");
    await expect(page.locator("#night")).toContainText("The well was unfinished at frost.");
    await action(page, /^Start a fresh spring/);
    await expect(page.locator("#calendar")).toContainText("Day 1");
    await expect(page.locator("#load")).toContainText("Empty");
  } finally {
    await context.close();
  }
});
