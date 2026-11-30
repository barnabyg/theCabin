import { expect, type Page, test } from "@playwright/test";
import { action } from "./controls";

// A cabin at K4 with a tent pitched two tiles south at K6, set up through an edited save. The
// first stage takes ten minutes, so a few minutes of daylight make it a two-day job.
const k4 = { x: 10, y: 3 };
const k6 = { x: 10, y: 5 };
const COLS = 16;
const cabinRecord = (stage: number, delivered = { logs: 4, stone: 2 }) => ({
  origin: k4,
  facing: "south",
  delivered,
  stage,
  hearth: { fuel: 0, lit: false },
});
type Save = Record<string, unknown>;
const scenarios = {
  harvest: {
    key: "the-cabin.first-harvest",
    save: /^Save spring day/,
    homestead: (data: Save) => data,
  },
  winter: {
    key: "the-cabin.first-winter",
    save: /^Save First winter/,
    homestead: (data: Save) => (data.market as { homestead: Save }).homestead,
  },
};

/** Start the scenario, save it, rewrite the saved homestead and reload into it. */
async function setUp(
  page: Page,
  scenario: keyof typeof scenarios,
  edit: (homestead: Save) => void,
) {
  const { key, save, homestead } = scenarios[scenario];
  await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T12:01:00Z"));
  await page.goto(`/?scenario=${scenario}`);
  await action(page, save);
  const saved = JSON.parse((await page.evaluate((k) => localStorage.getItem(k), key)) ?? "{}");
  const home = homestead(saved);
  Object.assign(home, { position: k4, selected: k4 });
  edit(home);
  await page.evaluate(([k, value]) => localStorage.setItem(k, value), [key, JSON.stringify(saved)]);
  await page.reload();
}

const withTent = (home: Save) => {
  home.tent = { pitched: k6 };
};
const setDay = (home: Save, day: number) => {
  (home.spring as { day: number }).day = day;
};
const workOrder = (page: Page) =>
  page.getByRole("button", { name: "Work on cabin until stage done", exact: true });
const ticks = (page: Page, n: number) => page.clock.runFor(n * 320);

test("one command finishes a cabin stage across a night in the tent", async ({ page }) => {
  await setUp(page, "harvest", (home) => {
    Object.assign(home, { cabins: [cabinRecord(0)], daylight: 4 });
    withTent(home);
  });
  await expect(page.locator("#calendar")).toContainText("Day 1");
  await workOrder(page).click();
  await expect(page.locator("#haul-summary")).toHaveText(
    "Working · Set footings and sills · Until done",
  );
  await expect(page.locator("#haul-summary")).toHaveAttribute("data-route", "K4");
  await ticks(page, 20);
  // Two minutes of work and the walk to the tent used the day. The settler slept there and
  // walked back at dawn for the last eight minutes.
  await expect(page.locator("#calendar")).toContainText("Day 2");
  await expect(page.locator("#haul")).toBeHidden();
  await expect(page.locator("#message")).toHaveText("Set footings and sills done.");
  await expect(page.locator("#inspect")).toContainText("Sills set");
});

test("pause, save and resume a work order; it carries on at the same point", async ({ page }) => {
  await setUp(page, "harvest", (home) => {
    Object.assign(home, { cabins: [cabinRecord(0)], daylight: 4 });
    withTent(home);
  });
  await workOrder(page).click();
  await action(page, /^Pause work/);
  await expect(page.locator("#haul-summary")).toHaveText(
    "Paused · Set footings and sills · Until done",
  );
  const clock = await page.locator("#clock").textContent();
  await ticks(page, 10);
  expect(await page.locator("#clock").textContent()).toBe(clock);
  await expect(page.locator("#inspect")).toContainText("Set footings and sills · 0:02/0:10 h");
  await action(page, /^Resume work/);
  await action(page, /^Pause work/);
  await action(page, /^Save spring day/);
  await page.reload();
  await expect(page.locator("#haul-summary")).toHaveText(
    "Paused · Set footings and sills · Until done",
  );
  await expect(page.locator("#load")).toHaveText("Empty (0/2)");
  await action(page, /^Resume work/);
  await ticks(page, 20);
  await expect(page.locator("#calendar")).toContainText("Day 2");
  await expect(page.locator("#inspect")).toContainText("Sills set");
});

test("without shelter the order stops before dusk, leaving time to pitch the tent", async ({
  page,
}) => {
  await setUp(page, "harvest", (home) => {
    Object.assign(home, { cabins: [cabinRecord(0)], daylight: 50 });
  });
  await workOrder(page).click();
  await ticks(page, 5);
  const stop = /^Dusk is near and there is no shelter\. Pitch the tent/;
  await expect(page.locator("#message")).toHaveText(stop);
  await expect(page.locator("#clock")).toHaveText("0h 45m");
  await expect(page.locator("#calendar")).toContainText("Day 1");
  await expect(page.locator("#inspect")).toContainText("Set footings and sills · 0:05/0:10 h");
  // The order stays resumable, and stops again for the same reason.
  await action(page, /^Resume work/);
  await expect(page.locator("#message")).toHaveText(stop);
  await action(page, /^Cancel work/);
  await expect(page.locator("#haul")).toBeHidden();
  await expect(page.locator("#message")).toHaveText(
    "Work order cancelled. The hours worked stay with the task.",
  );
  await expect(page.locator("#inspect")).toContainText("Set footings and sills · 0:05/0:10 h");
});

test("the order fetches stored stone, then stops for a missing material", async ({ page }) => {
  await setUp(page, "harvest", (home) => {
    const plots = home.plots as { stock: { stone: number } }[];
    plots[k6.y * COLS + k6.x].stock.stone = 1;
    Object.assign(home, { cabins: [cabinRecord(0, { logs: 1, stone: 0 })], storage: k6 });
  });
  await workOrder(page).click();
  await ticks(page, 10);
  await expect(page.locator("#message")).toHaveText("Set footings and sills done.");
  await expect(page.locator("#inspect")).toContainText("Delivered · 1 logs, 1 stone");
  await workOrder(page).click();
  await expect(page.locator("#message")).toHaveText(
    "Missing material · Raise wall posts needs 2 more logs. Bring them to the cabin, then choose Resume work.",
  );
  await expect(page.locator("#haul-summary")).toHaveText("Paused · Raise wall posts · Until done");
});

// Tonight's stops leave an hour of daylight, plus the walk to the tent, to prepare.
test("the last day stops the order before dark instead of resting into frost", async ({ page }) => {
  await setUp(page, "harvest", (home) => {
    Object.assign(home, { cabins: [cabinRecord(0)], daylight: 70 });
    setDay(home, 6);
    withTent(home);
  });
  await workOrder(page).click();
  await ticks(page, 5);
  await expect(page.locator("#message")).toHaveText(
    "Last day · The work order stops an hour before dark. The scenario ends tonight.",
  );
  await expect(page.locator("#clock")).toHaveText("1h 02m");
  await expect(page.locator("#calendar")).toContainText("Day 6");
  await expect(page.locator("#haul-summary")).toHaveText(
    "Paused · Set footings and sills · Until done",
  );
});

test("a rain day stops the order at dawn so the settler can prepare", async ({ page }) => {
  await setUp(page, "winter", (home) => {
    Object.assign(home, { cabins: [cabinRecord(0)], daylight: 4 });
    setDay(home, 75);
    withTent(home);
  });
  await workOrder(page).click();
  await ticks(page, 5);
  await expect(page.locator("#calendar")).toContainText(
    "Day 76 · Winter begins 1 December, in 16 days · Rain tonight",
  );
  await expect(page.locator("#message")).toHaveText(/^Rain tonight · The work order waits at dawn/);
  await expect(page.locator("#haul-summary")).toHaveText(
    "Paused · Set footings and sills · Until done",
  );
  await action(page, /^Resume work/);
  await ticks(page, 10);
  await expect(page.locator("#message")).toHaveText("Set footings and sills done.");
  await expect(page.locator("#calendar")).toContainText("Day 76");
});

test("a winter night without stored rations stops the order before dark", async ({ page }) => {
  await setUp(page, "winter", (home) => {
    Object.assign(home, { cabins: [cabinRecord(0)], daylight: 70 });
    setDay(home, 92);
    withTent(home);
  });
  await workOrder(page).click();
  await ticks(page, 5);
  await expect(page.locator("#message")).toHaveText(
    /^Hunger and thirst · No meal or drink stored for tonight/,
  );
  await expect(page.locator("#clock")).toHaveText("1h 02m");
  await expect(page.locator("#inspect")).toContainText("Set footings and sills · 0:08/0:10 h");
  await expect(page.locator("#calendar")).toContainText("Day 92");
  await expect(page.locator("#haul-summary")).toHaveText(
    "Paused · Set footings and sills · Until done",
  );
});

test("work until done clears a stump over two days", async ({ page }) => {
  await setUp(page, "harvest", (home) => {
    const plots = home.plots as { timber: string | null }[];
    plots[k4.y * COLS + k4.x].timber = "Stump";
    home.daylight = 100;
    withTent(home);
  });
  await action(page, /^Work until done · Clear stump with spade/);
  await ticks(page, 20);
  await expect(page.locator("#calendar")).toContainText("Day 2");
  await expect(page.locator("#message")).toHaveText("Clear stump done.");
  await expect(page.locator("#inspect")).toContainText("Grassland");
});

test("a work order carries a realistic stage of many hours over several days", async ({ page }) => {
  // Set footings and sills under the realistic rules: 22 h of work, about two long May days.
  await setUp(page, "harvest", (home) => {
    Object.assign(home, {
      rules: "realistic",
      cabins: [{ ...cabinRecord(0, { logs: 4, stone: 6 }), rules: "realistic" }],
    });
    withTent(home);
  });
  await workOrder(page).click();
  await expect(page.locator("#haul-summary")).toHaveText(
    "Working · Set footings and sills · Until done",
  );
  await expect
    .poll(
      async () => {
        await ticks(page, 10);
        return page.locator("#message").textContent();
      },
      { timeout: 60_000 },
    )
    .toBe("Set footings and sills done.");
  // A May day holds about 13 h of work, so the stage finishes on the second day.
  await expect(page.locator("#calendar")).toContainText("Day 2");
  await expect(page.locator("#inspect")).toContainText("Sills set");
});
