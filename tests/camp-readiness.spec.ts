import { expect, test } from "@playwright/test";
import { action, at, cabinRecord, pausedClock, plotAt, standAt, walkTo } from "./controls";
import { day, openWinter, rest, restWeek, setDay } from "./winter-route";

test("builders return to a provisioned tent for three nights and pause before the fourth", async ({
  page,
}) => {
  await pausedClock(page);
  await openWinter(page, ({ market: { homestead: home } }) => {
    standAt(home, "P11");
    home.tent = { pitched: at("P11"), campfire: { fuel: 4, lit: true } };
    home.cabins = [cabinRecord(1, { rules: "realistic", delivered: { logs: 16, stone: 6 } })];
    Object.assign(plotAt(home, "P11").stock, { food: 3, water: 4 });
  });
  const night = page.locator("#night");
  await expect(night).toContainText("3 prepared nights");
  await expect(night).toContainText("Meals run out first");
  await walkTo(page, "P9");
  await expect(night).toContainText("Return to the tent at P11");
  await action(page, /^Work on cabin until stage done/);
  await expect
    .poll(
      async () => {
        await page.clock.runFor(3200);
        return page.locator("#haul-summary").textContent();
      },
      // Each step runs days of work and draws frames, which is slow on a busy CPU.
      { intervals: [0], timeout: 60_000 },
    )
    .toContain("Paused");
  await expect(page.locator("#calendar")).toContainText("Autumn · Day 4 ");
  await expect(page.locator("#message")).toContainText(/forage/i);
  await action(page, /^Save First winter/);
  await page.reload();
  await expect(page.locator("#haul-summary")).toContainText("Paused");
  await walkTo(page, "P11");
  await expect(night).toContainText("0 meals · 1 drink");
  await restWeek(page);
  await expect(page.locator("#message")).toContainText(/forage/i);
  await expect(page.locator("#calendar")).toContainText("Autumn · Day 4 ");
  await rest(page);
  await expect(page.locator("#calendar")).toContainText("Autumn · Day 5 ");
});

test("camp readiness accounts for the road home before counting distant supplies", async ({
  page,
}) => {
  await openWinter(page, ({ market: { homestead: home } }) => {
    standAt(home, "U11");
    home.daylight = 40;
    home.tent = { pitched: at("L11"), campfire: { fuel: 3, lit: true } };
    Object.assign(plotAt(home, "L11").stock, { food: 3, water: 3 });
  });
  await expect(page.locator("#night")).toContainText("3 prepared nights");
  await action(page, /^Walk to town/);
  await expect(page.getByRole("dialog")).toContainText("Walking to town takes");
  await action(page, /^Continue anyway$/);
  await expect(page.getByRole("button", { name: /^Walk home/ })).toBeDisabled();
  await expect(page.locator("#night")).toContainText("0 prepared nights here tonight");
  await expect(page.locator("#night")).toContainText("takes 39 min. Only 10 min");
});

test("the last prepared tent night ends at winter even with autumn supplies left", async ({
  page,
}) => {
  await openWinter(page, ({ market: { homestead: home } }) => {
    setDay(home, day.winter - 1);
    home.tent = { pitched: at("L11"), campfire: { fuel: 4, lit: true } };
    Object.assign(plotAt(home, "L11").stock, { food: 4, water: 4 });
  });
  await expect(page.locator("#night")).toContainText("1 prepared night");
  await expect(page.locator("#night")).toContainText("Prepared until winter");
  await restWeek(page);
  await expect(page.locator("#calendar")).toContainText("Winter · Day 52");
  await expect(page.locator("#night")).toContainText("0 prepared nights");
  await restWeek(page);
  await expect(page.locator("#calendar")).toContainText("Winter · Day 52");
  await rest(page);
  await expect(page.locator("#night")).toContainText("Another missed meal forces retreat");
  await rest(page);
  await expect(page.getByRole("heading", { name: "Retreat to town" })).toBeVisible();
});

test("missing shelter, food and water together costs one hour after save and resume", async ({
  page,
}) => {
  await openWinter(page);
  await walkTo(page, "M11");
  await rest(page);
  await action(page, /^Save First winter/);
  await page.reload();
  await expect(page.locator("#clock")).toHaveText("10h 05m");
  const night = page.locator("#night");
  await expect(night).toContainText("slept outside");
  await expect(night).toContainText("missed a meal");
  await expect(night).toContainText("missed a drink");
});
