import { expect, test, type Page } from "@playwright/test";
import { action, walkTo } from "./controls";

const floats = (page: Page) => page.locator("#tiles .labour-float");
const floatText = (page: Page, text: string) =>
  page.locator(`#tiles .labour-float span[data-text="${text}"]`);
const effects = (page: Page) => page.locator("#terrain");

// Count AudioContext construction and every sound source started.
async function spyOnAudio(page: Page) {
  await page.addInitScript(() => {
    const record = window as unknown as { audioContexts: number; soundsStarted: number };
    record.audioContexts = 0;
    record.soundsStarted = 0;
    const Original = window.AudioContext;
    window.AudioContext = class extends Original {
      constructor(options?: AudioContextOptions) {
        super(options);
        record.audioContexts++;
      }
    };
    for (const node of [AudioBufferSourceNode, OscillatorNode]) {
      const start = node.prototype.start;
      node.prototype.start = function (this: AudioScheduledSourceNode, ...args: number[]) {
        record.soundsStarted++;
        return start.apply(this, args as []);
      };
    }
  });
}
const audio = (page: Page) =>
  page.evaluate(() => {
    const record = window as unknown as { audioContexts: number; soundsStarted: number };
    return { contexts: record.audioContexts, started: record.soundsStarted };
  });

async function pausedClock(page: Page) {
  await page.clock.install({ time: new Date("2026-01-01T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-01T12:01:00Z"));
}

test("felling floats its yield and cost, tips the tree and plays a chop", async ({ page }) => {
  await spyOnAudio(page);
  await pausedClock(page);
  await page.goto("/");
  await walkTo(page, "D4");
  await action(page, /^Fell tree/);
  await expect(page.locator("#message")).toHaveText("Fell tree · 4 logs · D4");
  await expect(floats(page)).toHaveCount(1);
  await expect(floatText(page, "+4 logs")).toHaveCount(1);
  await expect(floatText(page, "−12 min")).toHaveCount(1);
  // Hidden from assistive technology, never focusable or clickable.
  await expect(floats(page)).toHaveAttribute("aria-hidden", "true");
  await expect(floats(page)).toHaveClass(/rising/);
  await expect(floats(page)).toHaveCSS("pointer-events", "none");
  await expect(page.getByText("+4 logs")).toHaveCount(0);
  await expect(
    page.locator("#tiles .labour-float button, #tiles .labour-float [tabindex]"),
  ).toHaveCount(0);
  // The pine tips over before the stump appears. The game already records the stump.
  await expect(effects(page)).toHaveAttribute("data-effects", "fall");
  await expect(page.locator("#inspect")).toContainText("Stump");
  expect((await audio(page)).contexts).toBe(1);
  expect((await audio(page)).started).toBeGreaterThan(0);

  await page.clock.runFor(1000);
  await expect(effects(page)).toHaveAttribute("data-effects", "");
  await page.clock.runFor(1000);
  await expect(floats(page)).toHaveCount(0);

  await action(page, /^Split 1 log/);
  await expect(floatText(page, "+2 firewood")).toHaveCount(1);
  await expect(floatText(page, "−4 min")).toHaveCount(1);
  await expect(effects(page)).toHaveAttribute("data-effects", "chips");
  await page.clock.runFor(1000);
  await expect(effects(page)).toHaveAttribute("data-effects", "");

  // Moving a load costs time but makes nothing.
  await action(page, /^Pick up logs/);
  await expect(floats(page).last().locator("span")).toHaveCount(1);
  await expect(floatText(page, "−1 min")).toHaveCount(1);
  // Walking stays quiet.
  await page.clock.runFor(2000);
  await walkTo(page, "E4");
  await expect(floats(page)).toHaveCount(0);
});

test("reduced motion shows gains statically and skips every animation", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await pausedClock(page);
  await page.goto("/");
  await walkTo(page, "D4");
  await action(page, /^Fell tree/);
  await expect(floatText(page, "+4 logs")).toHaveCount(1);
  await expect(floats(page)).not.toHaveClass(/rising/);
  await expect(floats(page)).toHaveCSS("animation-name", "none");
  await expect(effects(page)).toHaveAttribute("data-effects", "");
  await action(page, /^Split 1 log/);
  await expect(effects(page)).toHaveAttribute("data-effects", "");
  await page.clock.runFor(2000);
  await expect(floats(page)).toHaveCount(0);
});

async function lightMarketHearth(page: Page) {
  await page.goto("/?scenario=market");
  await walkTo(page, "D4");
  await action(page, /^Fell tree/);
  await action(page, /^Split 1 log/);
  await action(page, /^Pick up firewood/);
  await walkTo(page, "K4");
  await action(page, /^Add firewood/);
  await action(page, /^Light hearth/);
  await expect(page.locator("#inspect")).toContainText("Lit");
  // The cutaway roof hides the chimney, so its smoke shows from outside.
  await expect(effects(page)).not.toHaveAttribute("data-effects", /smoke/);
  await page.keyboard.press("ArrowUp");
  await expect(page.locator("#message")).toHaveText("Walked to K3");
}

test("a lit hearth smokes and glows at sundown", async ({ page }) => {
  await lightMarketHearth(page);
  await expect(effects(page)).toHaveAttribute("data-effects", "smoke");
  await action(page, /^Wait until sundown/);
  await expect(effects(page)).toHaveAttribute("data-effects", "glow smoke");
});

test("reduced motion keeps the night glow but no smoke", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await lightMarketHearth(page);
  await expect(effects(page)).toHaveAttribute("data-effects", "");
  await action(page, /^Wait until sundown/);
  await expect(effects(page)).toHaveAttribute("data-effects", "glow");
});

test("labour makes no sound while muted", async ({ page }) => {
  await spyOnAudio(page);
  await page.goto("/");
  const sounds = page.getByRole("button", { name: "Game sounds" });
  await expect(sounds).toHaveAttribute("aria-pressed", "true");
  await sounds.click();
  await expect(sounds).toHaveAttribute("aria-pressed", "false");
  await walkTo(page, "D4");
  await action(page, /^Fell tree/);
  await action(page, /^Split 1 log/);
  await expect(floatText(page, "+2 firewood")).toHaveCount(1);
  await action(page, /^Pick up logs/);
  await action(page, /^Set down load/);
  expect(await audio(page)).toEqual({ contexts: 0, started: 0 });
  // The setting persists for the next visit.
  await page.reload();
  await expect(sounds).toHaveAttribute("aria-pressed", "false");
  await walkTo(page, "D4");
  await action(page, /^Fell tree/);
  expect(await audio(page)).toEqual({ contexts: 0, started: 0 });
});
