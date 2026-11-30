import { expect, test, type Page } from "@playwright/test";
import { action, objects, pausedClock, pointDoorAt, selectTile } from "./controls";

const objectsAt = async (page: Page, code: string) =>
  (await objects(page)).filter((o) => o.startsWith(`${code} `));

test("clear the chosen cabin footprint, store each load and build from the stockpile", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T12:01:00Z"));
  await page.goto("/?build=cabin");
  await action(page, /^Build menu/);
  await pointDoorAt(page, "E5");
  await expect(page.getByRole("button", { name: "Reserve footprint" })).toBeDisabled();
  await action(page, /^Return to clearing/);
  await action(page, /^Mark storage area/); // G6, where the settler starts
  await action(page, /^Build menu/);
  await selectTile(page, "G6");
  await expect(page.locator("#plan-menu")).toHaveAttribute("data-blocked", /G6 · Storage area/);
  await expect(page.getByRole("button", { name: "Reserve footprint" })).toBeDisabled();
  await pointDoorAt(page, "E5");
  await expect(page.locator("#plan-menu")).toContainText("go to the storage area");
  await action(page, /^Reserve and clear$/);
  await expect(page.locator("#haul")).toContainText("Clearing · Cabin site");
  await expect(page.locator("#haul-summary")).toHaveAttribute("data-route", /^D4 → /);
  await page.clock.runFor(8 * 320);
  await action(page, /^Pause clearing/);
  // Fell, limb and buck, clear the stump, pick up one log and drag it toward storage.
  await expect(page.locator("#load")).toHaveText("1 log (1/1)");
  const clock = await page.locator("#clock").textContent();
  await page.clock.runFor(5000);
  expect(await page.locator("#clock").textContent()).toBe(clock);
  await action(page, /^Resume clearing/);
  await page.clock.runFor(30000);
  // The blueprint was reserved first, so the cabin guide takes over without the Build menu.
  await expect(page.locator("#haul")).toBeHidden();
  await expect(page.locator("#message")).toContainText("Cabin site cleared");
  await expect(page.locator("#cabin-guide")).toBeVisible();
  await expect(page.locator("#inspect")).toContainText("On the ground · 2 logs, 2 stone");
  // Clearing the stump alone takes five hours.
  await expect(page.locator("#clock")).toHaveText("2h 13m");
  await selectTile(page, "C4");
  await expect(page.locator("#inspect")).toContainText("Tree");
  for (const material of ["logs", "stone"]) {
    await selectTile(page, "G6");
    const walk = page.getByRole("button", { name: /^Walk here/ });
    if (await walk.count()) await walk.click();
    await action(page, new RegExp(`^Repeat haul · ${material} to the cabin`));
    await page.clock.runFor(25000);
  }
  await action(page, /^Set footings and sills/);
  await expect(page.locator("#inspect")).toContainText("Sills set");
});

test("save a loaded clearing trip and resume after an overnight rest", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T12:01:00Z"));
  await page.goto("/?scenario=harvest&rules=quick");
  await action(page, /^Mark storage area/);
  await action(page, /^Build menu/);
  await pointDoorAt(page, "E5");
  await action(page, /^Reserve and clear/);
  await page.clock.runFor(8 * 320);
  await action(page, /^Save spring day/);
  await page.reload();
  await expect(page.locator("#haul")).toContainText("Paused");
  await expect(page.locator("#load")).toHaveText("1 log (1/1)");
  await action(page, /^Rest until tomorrow/);
  await action(page, /^Resume clearing/);
  await page.clock.runFor(30000);
  await expect(page.locator("#message")).toContainText("Cabin site cleared");
  await expect(page.locator("#inspect")).toContainText("2 logs, 2 stone");
});

test("reserve the wooded site over its tree and rock, propose storage and restart clearing", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T12:01:00Z"));
  await page.goto("/?build=cabin");
  await action(page, /^Build menu/);
  await pointDoorAt(page, "E5");
  const menu = page.locator("#plan-menu");
  await expect(menu).toHaveAttribute("data-blocked", /D4 · Tree/);
  await expect(menu).toContainText("the nearest open ground");
  await action(page, /^Reserve and clear$/);
  // The proposed storage tile is where the clearing order sends its loads.
  const route = await page.locator("#haul-summary").getAttribute("data-route");
  const storage = route?.match(/→ (\w+)$/)?.[1];
  if (!storage) throw new Error("No storage proposed");
  await action(page, /^Pause clearing/);
  await action(page, /^Cancel clearing/);
  // Cancelling keeps the blueprint and the guide offers to restart the clearing.
  const guide = page.locator("#cabin-guide");
  await expect(guide).toContainText("Fell and buck the trees, clear the stumps and break the rock");
  await action(page, /^Next step · Clear site$/);
  await page.clock.runFor(35000);
  await expect(page.locator("#message")).toContainText("Cabin site cleared");
  await expect(guide).not.toContainText(
    "Fell and buck the trees, clear the stumps and break the rock",
  );
  await selectTile(page, storage);
  await expect(page.locator("#inspect")).toContainText("Storage area");
  await expect(page.locator("#inspect")).toContainText("2 logs, 2 stone");
  // Deliver through the guide until the sills can be set.
  const next = guide.getByRole("button");
  for (let step = 0; step < 30 && !(await next.textContent())?.startsWith("Set footings"); step++)
    await next.click();
  await next.click();
  await expect(page.locator("#inspect")).toContainText("Sills set");
});

/** Start First harvest with storage at G6 and only `daylight` minutes left on day one. */
async function shortHarvestDay(page: Page, daylight: number) {
  await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T12:01:00Z"));
  await page.goto("/?scenario=harvest&rules=quick");
  await action(page, /^Mark storage area/);
  await action(page, /^Save spring day/);
  await page.evaluate((minutes) => {
    const key = "the-cabin.first-harvest";
    const save = JSON.parse(localStorage.getItem(key) ?? "{}");
    save.daylight = minutes;
    localStorage.setItem(key, JSON.stringify(save));
  }, daylight);
  await page.reload();
  await action(page, /^Build menu/);
  await pointDoorAt(page, "E5");
  await action(page, /^Reserve and clear$/);
}

test("a clearing order bucks until dusk, keeps the work through a save and finishes the next day", async ({
  page,
}) => {
  // Five minutes' walk and 35 minutes' felling leave 20 minutes of bucking before dusk.
  await shortHarvestDay(page, 60);
  await page.clock.runFor(10 * 320);
  await expect(page.locator("#calendar")).toContainText("Day 2");
  await expect(page.locator("#message")).toHaveText(
    "Dusk paused the clearing. Choose Resume clearing to go on.",
  );
  await expect(page.locator("#haul")).toContainText("Paused");
  await action(page, /^Save spring day/);
  await page.reload();
  await selectTile(page, "D4");
  await expect(page.locator("#inspect")).toContainText("Felled tree");
  await expect(page.locator("#inspect")).toContainText(
    "Limb and buck · 2 logs · 0:20/1:30 h worked",
  );
  await expect(objectsAt(page, "D4")).resolves.toContain("D4 felled");
  await action(page, /^Resume clearing/);
  await page.clock.runFor(35000);
  await expect(page.locator("#message")).toContainText("Cabin site cleared");
  await expect(page.locator("#inspect")).toContainText("2 logs, 2 stone");
});

test("a clearing order pauses with a reason when the next felling does not fit before dusk", async ({
  page,
}) => {
  await shortHarvestDay(page, 30);
  await page.clock.runFor(10 * 320);
  await expect(page.locator("#haul")).toContainText("Paused");
  await expect(page.locator("#message")).toHaveText(
    "Not enough daylight left for the next step, fell tree (35 min). Resume clearing tomorrow.",
  );
  await expect(page.locator("#clock")).toHaveText("0h 25m");
  await action(page, /^Rest until tomorrow/);
  await action(page, /^Resume clearing/);
  await page.clock.runFor(35000);
  await expect(page.locator("#message")).toContainText("Cabin site cleared");
});

test("reserve and clear gathers the gravel bar's stone into storage", async ({ page }) => {
  await pausedClock(page);
  await page.goto("/?scenario=harvest&rules=quick");
  await action(page, /^Mark storage area/); // G6, where the settler starts
  await action(page, /^Save spring day/);
  // Leave one stone on each bar tile under the footprint at L6, through the save.
  await page.evaluate(() => {
    const key = "the-cabin.first-harvest";
    const save = JSON.parse(localStorage.getItem(key) ?? "{}");
    for (const x of [11, 12, 13]) save.plots[6 * 16 + x].looseStone = 1;
    localStorage.setItem(key, JSON.stringify(save));
  });
  await page.reload();
  await action(page, /^Build menu/);
  await pointDoorAt(page, "M7");
  await expect(page.locator("#plan-menu")).toContainText("Blocked · 3 × Gravel bar");
  await expect(page.getByRole("button", { name: "Reserve footprint" })).toBeDisabled();
  await action(page, /^Reserve and clear$/);
  await expect(page.locator("#haul-summary")).toHaveAttribute("data-route", "L6 → G6");
  await page.clock.runFor(30000);
  await expect(page.locator("#message")).toContainText("Cabin site cleared");
  await expect(page.locator("#inspect")).toContainText("On the ground · 3 stone");
  for (const code of ["L7", "M7", "N7"])
    expect((await objectsAt(page, code)).join(" ")).not.toContain("gravel");
  await expect(page.locator("#cabin-guide")).not.toContainText("Fell and buck the trees");
});
