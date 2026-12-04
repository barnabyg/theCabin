import { expect, test } from "@playwright/test";
import { action, plotAt, standAt, walkTo } from "./controls";
import { day, finishedCabin, finishedPantry, openWinter, rest, setDay } from "./winter-route";

test("recover after missing a winter meal and drink by bringing both back to the pantry", async ({
  page,
}) => {
  await openWinter(page, ({ market }) => {
    const home = market.homestead;
    setDay(home, day.winter - 1);
    finishedCabin(home, 10, true);
    finishedPantry(home);
    // A lifted turnip harvest still lying on its bed.
    plotAt(home, "L11").stock.food = 2;
    standAt(home, "P9");
  });
  await expect(page.locator("#night")).toContainText("Winter starts tomorrow");
  await expect(page.locator("#night")).toContainText("first meal and drink");
  await rest(page);
  await rest(page);
  await expect(page.locator("#night")).toContainText("Hungry");
  await expect(page.locator("#night")).toContainText("Thirsty");
  await action(page, /^Save First winter/);
  await page.reload();
  await expect(page.locator("#night")).toContainText("Hungry");
  await walkTo(page, "L11");
  await action(page, /^Pick up food/);
  await walkTo(page, "K11");
  await action(page, /^Store harvest/);
  await walkTo(page, "L12");
  await action(page, /^Fill drinking pail/);
  await walkTo(page, "K11");
  await action(page, /^Store drinking water/);
  await expect(page.locator("#night")).toContainText("2 meals");
  await expect(page.locator("#night")).toContainText("4 drinks");
  await walkTo(page, "P9");
  await rest(page);
  await expect(page.locator("#calendar")).toContainText(`Day ${day.winter + 2}`);
  await expect(page.locator("#night")).toContainText("1 meal");
  await expect(page.locator("#night")).toContainText("3 drinks");
  await expect(page.locator("#night")).not.toContainText("Hungry");
  await expect(page.locator("#night")).not.toContainText("Thirsty");
});

for (const cause of ["hunger", "thirst"]) {
  test(`retreat after two nights of ${cause}`, async ({ page }) => {
    await openWinter(page, ({ market }) => {
      const home = market.homestead;
      setDay(home, day.winter);
      finishedCabin(home, 10, true);
      if (cause === "hunger") finishedPantry(home, "K11", 0, 5);
      else finishedPantry(home, "K11", 5, 0);
      standAt(home, "P9");
    });
    await rest(page);
    await expect(page.locator("#night")).toContainText(cause === "hunger" ? "Hungry" : "Thirsty");
    await rest(page);
    await expect(page.getByRole("heading", { name: "Retreat to town" })).toBeVisible();
    await expect(page.locator("#night")).toContainText(cause);
    await expect(page.getByRole("button", { name: /^Rest until tomorrow/ })).toHaveCount(0);
    await action(page, /^Save First winter/);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Retreat to town" })).toBeVisible();
    await expect(page.locator("#night")).toContainText(cause);
  });
}
