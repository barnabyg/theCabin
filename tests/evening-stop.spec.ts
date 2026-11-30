import { expect, type Page, test } from "@playwright/test";
import { action, fellTree, walkTo } from "./controls";

// Making camp and Market day have no night to rest through, so a work order there stops with
// an hour of daylight left, plus the walk to the tent, instead of working on into the dark.

const ticks = (page: Page, n: number) => page.clock.runFor(n * 320);
const summary = (page: Page) => page.locator("#haul-summary");
const resume = (page: Page) => page.getByRole("button", { name: "Resume work", exact: true });

/** Freeze the page clock so the order's ticks run only when the test runs them. */
async function pauseClock(page: Page) {
  await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T12:01:00Z"));
}

test("Making camp stops a timber order an hour before dark, without starting the night", async ({
  page,
}) => {
  const evening = "Evening · The work order stops an hour before dark. Make ready for the night.";
  await pauseClock(page);
  await page.goto("/");
  // Pitch the tent at G6, then fell D4 and split one of its logs at camp, so the five-hour stump
  // no longer fits the day.
  await action(page, /^Pitch tent/);
  await walkTo(page, "D4");
  await fellTree(page);
  await action(page, /^Pick up logs/);
  await walkTo(page, "G6");
  await action(page, /^Split 1 log → 3 firewood · 105 min/);
  await walkTo(page, "D4");
  await expect(page.locator("#clock")).toHaveText("5h 18m");
  await action(page, /^Work until done · Clear stump with spade/);
  await ticks(page, 20);
  await expect(page.locator("#message")).toHaveText(evening);
  await expect(summary(page)).toHaveText("Paused · Clear stump · Until done");
  const clock = page.locator("#clock");
  // The order worked the stump until only the five-minute walk to the tent and an hour were
  // left, and the stump stays part cleared.
  await expect(clock).toHaveText("1h 05m");
  await expect(page.locator("#inspect")).toContainText(
    "Clear stump with spade · 4:13/5:00 h worked",
  );
  await expect(page.locator("#night")).toContainText("Before nightfall");
  // Resuming is offered and the order is kept, but it stops again for the evening.
  await expect(resume(page)).toBeEnabled();
  await expect(page.getByRole("button", { name: "Cancel work", exact: true })).toBeVisible();
  await resume(page).click();
  await ticks(page, 5);
  await expect(page.locator("#message")).toHaveText(evening);
  await expect(summary(page)).toHaveText("Paused · Clear stump · Until done");
  await expect(clock).toHaveText("1h 05m");
  await expect(page.locator("#night")).toContainText("Before nightfall");
});

// A cabin at K4 with a tent pitched two tiles south at K6, set up through an edited save. The
// first stage takes ten minutes, which 70 minutes of daylight cannot spare once the walk to
// the tent and the evening are kept in hand.
const k4 = { x: 10, y: 3 };
const k6 = { x: 10, y: 5 };
type Save = Record<string, unknown>;
const marketKey = "the-cabin.market-day";

/** Start Market day, save it, rewrite the saved homestead and reload into it. */
async function setUpMarketDay(page: Page, edit: (homestead: Save) => void) {
  await pauseClock(page);
  await page.goto("/?scenario=market");
  await action(page, /^Save market day/);
  const saved = JSON.parse(
    (await page.evaluate((k) => localStorage.getItem(k), marketKey)) ?? "{}",
  );
  const home = saved.homestead as Save;
  Object.assign(home, { position: k4, selected: k4 });
  edit(home);
  await page.evaluate(
    ([k, value]) => localStorage.setItem(k, value),
    [marketKey, JSON.stringify(saved)],
  );
  await page.reload();
}

test("Market day stops a cabin order an hour before sundown, with no night to rest", async ({
  page,
}) => {
  const evening = "Evening · The work order stops an hour before sundown.";
  await setUpMarketDay(page, (home) => {
    Object.assign(home, {
      cabins: [
        {
          origin: k4,
          facing: "south",
          delivered: { logs: 4, stone: 2 },
          stage: 0,
          hearth: { fuel: 0, lit: false },
        },
      ],
      daylight: 70,
      tent: { pitched: k6 },
    });
  });
  await page.getByRole("button", { name: "Work on cabin until stage done", exact: true }).click();
  await ticks(page, 5);
  await expect(page.locator("#message")).toHaveText(evening);
  await expect(page.locator("#clock")).toHaveText("1h 02m");
  await expect(summary(page)).toHaveText("Paused · Set footings and sills · Until done");
  // Resuming is offered and the order is kept, but it stops again for the evening.
  await expect(resume(page)).toBeEnabled();
  await resume(page).click();
  await ticks(page, 5);
  await expect(page.locator("#message")).toHaveText(evening);
  await expect(page.locator("#clock")).toHaveText("1h 02m");
  await expect(summary(page)).toHaveText("Paused · Set footings and sills · Until done");
  await expect(page.locator("#night")).not.toContainText("of 4");
});
