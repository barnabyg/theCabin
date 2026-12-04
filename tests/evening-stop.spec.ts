import { expect, type Page, test } from "@playwright/test";
import {
  action,
  at,
  cabinRecord,
  fellTree,
  pausedClock,
  standAt,
  startFromSave,
  walkTo,
} from "./controls";

const ticks = (page: Page, n: number) => page.clock.runFor(n * 320);
const summary = (page: Page) => page.locator("#haul-summary");
const resume = (page: Page) => page.getByRole("button", { name: "Resume work", exact: true });

test("an unprepared camp pauses timber work before dark", async ({ page }) => {
  const evening = "Before resting";
  await pausedClock(page);
  await startFromSave(page, (home) => {
    home.daylight = 619;
  });
  // Pitch the tent at L11, then fell I9 and split one of its logs at camp, so the five-hour stump
  // no longer fits the day.
  await action(page, /^Pitch tent/);
  await walkTo(page, "I9");
  await fellTree(page);
  await action(page, /^Pick up logs/);
  await walkTo(page, "L11");
  await action(page, /^Split 1 log → 3 firewood · 105 min/);
  await walkTo(page, "I9");
  await expect(page.locator("#clock")).toHaveText("5h 18m");
  await action(page, /^Work until done · Clear stump with spade/);
  await ticks(page, 20);
  await expect(page.locator("#message")).toContainText(evening);
  await expect(summary(page)).toHaveText("Paused · Clear stump · Until done");
  const clock = page.locator("#clock");
  // The order worked the stump until only the five-minute walk to the tent and an hour were
  // left, and the stump stays part cleared.
  await expect(clock).toHaveText("1h 11m");
  await expect(page.locator("#inspect")).toContainText(
    "Clear stump with spade · 4:07/5:00 h worked",
  );
  await expect(page.locator("#night")).toContainText("Camp readiness");
  // Resuming is offered and the order is kept, but it stops again for the evening.
  await expect(resume(page)).toBeEnabled();
  await expect(page.getByRole("button", { name: "Cancel work", exact: true })).toBeVisible();
  await resume(page).click();
  await ticks(page, 5);
  await expect(page.locator("#message")).toContainText(evening);
  await expect(summary(page)).toHaveText("Paused · Clear stump · Until done");
  await expect(clock).toHaveText("1h 11m");
  await expect(page.locator("#night")).toContainText("Camp readiness");
});

// A cabin at P9 with a tent pitched two tiles south at P11, set up through an edited save. The
// first stage takes ten minutes, which 70 minutes of daylight cannot spare once the walk to
// the tent and the evening are kept in hand.

test("a cabin order reserves time to prepare the tent", async ({ page }) => {
  const evening = "Before resting";
  await pausedClock(page);
  await startFromSave(page, (home) => {
    standAt(home, "P9");
    Object.assign(home, { cabins: [cabinRecord(0)], daylight: 70, tent: { pitched: at("P11") } });
  });
  await page.getByRole("button", { name: "Work on cabin until stage done", exact: true }).click();
  await ticks(page, 5);
  await expect(page.locator("#message")).toContainText(evening);
  await expect(page.locator("#clock")).toHaveText("1h 10m");
  await expect(summary(page)).toHaveText("Paused · Set footings and sills · Until done");
  // Resuming is offered and the order is kept, but it stops again for the evening.
  await expect(resume(page)).toBeEnabled();
  await resume(page).click();
  await ticks(page, 5);
  await expect(page.locator("#message")).toContainText(evening);
  await expect(page.locator("#clock")).toHaveText("1h 10m");
  await expect(summary(page)).toHaveText("Paused · Set footings and sills · Until done");
  await expect(page.locator("#night")).not.toContainText("of 4");
});
