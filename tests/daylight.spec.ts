import { expect, test, type Page } from "@playwright/test";
import { action, editStoredHome, look, rewriteHomestead, walkTo } from "./controls";

async function progress(page: Page) {
  return Number(await page.locator("#sun-arc").getAttribute("data-progress"));
}

/** Reopen First winter from its own save with `daylight` minutes left before sunset. */
async function resumeWith(page: Page, daylight: number) {
  await editStoredHome(page, (save) => {
    save.daylight = daylight;
  });
  await page.reload();
  await expect(page.locator("#clock")).toHaveText(
    `${Math.floor(daylight / 60)}h ${String(daylight % 60).padStart(2, "0")}m`,
  );
}

test("the October clock advances with walking and felling", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#clock-date")).toHaveText("11 October 1750");
  await expect(page.locator("#clock")).toHaveText("11h 08m");
  expect(await progress(page)).toBe(0);
  await walkTo(page, "I9");
  await action(page, /^Fell tree/);
  await expect(page.locator("#clock")).toHaveText("10h 28m");
  expect(await progress(page)).toBe(6);
});

test("December has less daylight than October", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#clock")).toHaveText("11h 08m");
  await rewriteHomestead(page, (home) => {
    home.spring.day = 52;
    home.daylight = 569;
  });
  await expect(page.locator("#calendar")).toContainText("Winter · Day 52");
  await expect(page.locator("#clock-date")).toHaveText("1 December 1750");
  await expect(page.locator("#time-of-day")).toHaveText("7:15 am");
  await expect(page.locator("#clock")).toHaveText("9h 29m");
  await expect(page.locator("#sun-arc")).toHaveAttribute("data-progress", "0");
});

test("a campaign save preserves the minutes before sunset", async ({ page }) => {
  await page.goto("/");
  await rewriteHomestead(page, (home) => {
    home.daylight = 90;
  });
  await expect(page.locator("#clock")).toHaveText("1h 30m");
  await expect(page.locator("#time-of-day")).toHaveText("4:04 pm");
});

test("the light warms two hours before sunset, dims and warns in the last hour", async ({
  page,
}) => {
  await page.goto("/?rules=quick");
  await action(page, /^Save First winter/);
  const light = async () => (await look(page)).light;
  await resumeWith(page, 121);
  await expect(page.locator("#time-of-day")).toHaveText("3:33 pm");
  await expect(page.locator("#daylight")).toHaveAttribute("data-phase", "day");
  await expect.poll(light).toMatchObject({ glow: 0, dusk: 0 });
  // Two hours before sunset the evening begins and the light starts to warm.
  await resumeWith(page, 100);
  await expect(page.locator("#time-of-day")).toHaveText("3:54 pm");
  await expect(page.locator("#daylight")).toHaveAttribute("data-phase", "evening");
  await expect(page.locator("#daylight-warning")).toBeHidden();
  await expect.poll(async () => (await light()).glow).toBeGreaterThan(0);
  expect((await light()).dusk).toBe(0);
  // From an hour and a half before sunset the scene dims; under an hour, the clock warns.
  await resumeWith(page, 59);
  await expect(page.locator("#time-of-day")).toHaveText("4:35 pm");
  await expect(page.locator("#daylight")).toHaveAttribute("data-phase", "low");
  await expect(page.locator("#daylight-warning")).toBeVisible();
  await expect(page.locator("#daylight-warning")).toHaveText("Under an hour of daylight left");
  await expect.poll(async () => (await light()).dusk).toBeGreaterThan(0);
});
