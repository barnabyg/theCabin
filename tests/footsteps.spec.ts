import { expect, type Page, test } from "@playwright/test";
import { action, fellTree, pausedClock, selectTile, takeSounds, walkTo } from "./controls";
import { day, openWinter, setDay } from "./winter-route";

// Footsteps, read through the named-sound hook: the ground follows the season and a load
// makes them heavier.

/** The labour sounds requested since the last read. */
const labour = async (page: Page) =>
  (await takeSounds(page)).filter(({ group }) => group === "labour");

test("walking in autumn treads leaf litter in the labour group", async ({ page }) => {
  await pausedClock(page);
  await page.goto("/");
  await expect(page.locator("#calendar")).toContainText("Autumn");
  await takeSounds(page);
  await walkTo(page, "I9");
  expect(await labour(page)).toMatchObject([
    { name: "footsteps-leaves", group: "labour", muted: false, audible: true },
  ]);
});

test("winter walks crunch snow", async ({ page }) => {
  await pausedClock(page);
  await openWinter(page, ({ market }) => setDay(market.homestead, day.winter));
  await expect(page.locator("#calendar")).toContainText("Winter");
  await takeSounds(page);
  await walkTo(page, "I9");
  expect(await labour(page)).toMatchObject([{ name: "footsteps-snow", group: "labour" }]);
});

test("the ground underfoot follows the season the clearing shows", async ({ page }) => {
  await pausedClock(page);
  await page.goto("/");
  const heard: string[] = [];
  for (const [season, code] of [
    ["Summer", "I9"],
    ["Autumn", "J9"],
    ["Winter", "K9"],
    ["Thaw", "L9"],
  ]) {
    await selectTile(page, code);
    // First winter has no summer and ends at the thaw, so dress the scene directly. The game
    // sets its own look again on the next render, after the walk.
    await page.evaluate(
      (season) =>
        (window as unknown as { __cabin3d: { setLook(look: object): void } }).__cabin3d.setLook({
          season,
          weather: "Clear",
        }),
      season,
    );
    await takeSounds(page);
    await page.getByRole("button", { name: /^Walk here/ }).click();
    heard.push(...(await labour(page)).map(({ name }) => name));
  }
  expect(heard).toEqual(["footsteps-grass", "footsteps-leaves", "footsteps-snow", "footsteps-mud"]);
});

test("carrying a load makes the footsteps heavier", async ({ page }) => {
  await pausedClock(page);
  await page.goto("/");
  await walkTo(page, "I9");
  await fellTree(page);
  await action(page, /^Pick up logs/);
  await takeSounds(page);
  await walkTo(page, "J9");
  expect(await labour(page)).toMatchObject([{ name: "footsteps-leaves-loaded", group: "labour" }]);
  await action(page, /^Set down log/);
  await takeSounds(page);
  await walkTo(page, "K9");
  expect(await labour(page)).toMatchObject([{ name: "footsteps-leaves" }]);
});

test("muted footsteps are reported but silent", async ({ page }) => {
  await pausedClock(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Game sounds" }).click();
  await takeSounds(page);
  await walkTo(page, "I9");
  expect(await labour(page)).toMatchObject([
    { name: "footsteps-leaves", muted: true, audible: false },
  ]);
});
