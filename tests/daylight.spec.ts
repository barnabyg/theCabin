import { expect, test, type Page } from "@playwright/test";
import { action, selectTile, walkTo } from "./controls";

async function minutesLeft(page: Page) {
  const [, hours, minutes] =
    /(\d+)h (\d+)m/.exec((await page.locator("#clock").textContent()) ?? "") ?? [];
  return Number(hours) * 60 + Number(minutes);
}

async function progress(page: Page) {
  return Number(await page.locator("#sun-arc").getAttribute("data-progress"));
}

test("the sun crosses the clock and the map darkens at nightfall", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#clock")).toHaveText("6h 00m");
  await expect(page.locator("#sun-arc")).toHaveAttribute("data-progress", "0");
  await expect(page.locator("#daylight")).toHaveAttribute("data-phase", "day");
  await expect(page.locator(".board")).toHaveAttribute("data-phase", "day");
  await expect(page.locator("#daylight-warning")).toBeHidden();
  await walkTo(page, "D4");
  await action(page, /^Fell tree/);
  expect(await progress(page)).toBeGreaterThan(0);
  await action(page, /^Wait for nightfall/);
  await expect(page.locator("#clock-label")).toHaveText("NIGHT WATCH");
  await expect(page.locator("#sun-arc")).toHaveAttribute("data-progress", "100");
  await expect(page.locator("#daylight")).toHaveAttribute("data-phase", "dark");
  await expect(page.locator(".board")).toHaveAttribute("data-phase", "dark");
  await expect(page.locator("#daylight-warning")).toBeHidden();
});

test("the light warms, dims and warns in the last hour of the market day", async ({ page }) => {
  await page.goto("/?scenario=market");
  await walkTo(page, "P6");
  let last = await progress(page);
  // Each round trip to town spends an hour. Stop while more than an hour remains.
  while ((await minutesLeft(page)) >= 120) {
    await action(page, /^Walk to town/);
    await action(page, /^Walk home/);
    const now = await progress(page);
    expect(now).toBeGreaterThan(last);
    last = now;
  }
  await expect(page.locator("#daylight")).toHaveAttribute("data-phase", "evening");
  await expect(page.locator("#daylight-warning")).toBeHidden();
  const board = page.locator(".board");
  const glow = () => board.evaluate((el) => Number(el.style.getPropertyValue("--glow")));
  expect(await glow()).toBeGreaterThan(0);
  // Pace the yard until under an hour of daylight remains.
  for (let step = 0; (await minutesLeft(page)) >= 60; step++)
    await walkTo(page, step % 2 ? "P6" : "P5");
  await expect(page.locator("#daylight")).toHaveAttribute("data-phase", "low");
  await expect(page.locator("#daylight-warning")).toBeVisible();
  await expect(page.locator("#daylight-warning")).toHaveText("Under an hour of daylight left");
  expect(await board.evaluate((el) => Number(el.style.getPropertyValue("--dusk")))).toBeGreaterThan(
    0,
  );
  // The light overlay must not swallow clicks on the tiles beneath it.
  await selectTile(page, "G6");
  await expect(page.getByRole("button", { name: "G6", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await action(page, /^Wait until sundown/);
  await expect(page.locator("#daylight")).toHaveAttribute("data-phase", "dark");
  await expect(page.locator("#daylight-warning")).toBeHidden();
  expect(await progress(page)).toBe(100);
});
