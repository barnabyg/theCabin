import { expect, type Page, test } from "@playwright/test";
import {
  action,
  cabinRecord,
  fellTree,
  pausedClock,
  rewriteHomestead,
  startFromSave,
  walkTo,
} from "./controls";

// Labour effects and map labels in the scene. Assertions read DOM state and
// the scene's test hook, never pixels.

interface Framing {
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  distance: number;
}
interface EffectsHook {
  screenAt(x: number, height: number, z: number): { x: number; y: number };
  setCamera(framing: Partial<Framing>): void;
  hearth(): number[];
}
// The view's test hook. The casts vanish when Playwright sends each function to the page.
type Scene = { __cabin3d: EffectsHook };
const hearth = (page: Page) => page.evaluate(() => (window as unknown as Scene).__cabin3d.hearth());
const screenAt = (page: Page, x: number, z: number) =>
  page.evaluate(([x, z]) => (window as unknown as Scene).__cabin3d.screenAt(x, 0, z), [x, z]);
const setCamera = (page: Page, framing: Partial<Framing>) =>
  page.evaluate((f) => (window as unknown as Scene).__cabin3d.setCamera(f), framing);

const floats = (page: Page) => page.locator(".scene-labels .labour-float");
const floatText = (page: Page, text: string) =>
  page.locator(`.scene-labels .labour-float span[data-text="${text}"]`);
const effects = (page: Page) => page.locator("#terrain");
const mapLabel = (page: Page, text: string) =>
  page.locator(`.scene-labels .map-label[data-text="${text}"]`);

// Count every sound source started.
async function spyOnAudio(page: Page) {
  await page.addInitScript(() => {
    const record = window as unknown as { soundsStarted: number };
    record.soundsStarted = 0;
    for (const node of [AudioBufferSourceNode, OscillatorNode]) {
      const start = node.prototype.start;
      node.prototype.start = function (this: AudioScheduledSourceNode, ...args: number[]) {
        record.soundsStarted++;
        return start.apply(this, args as []);
      };
    }
  });
}
const soundsStarted = (page: Page) =>
  page.evaluate(() => (window as unknown as { soundsStarted: number }).soundsStarted);

test("felling floats its cost over the scene and topples the tree, and bucking floats its yield", async ({
  page,
}) => {
  // This test watches the animation, so it opts out of the suite's reduced motion.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await spyOnAudio(page);
  await pausedClock(page);
  await page.goto("/");
  await walkTo(page, "I9");
  await action(page, /^Fell tree/);
  await expect(page.locator("#message")).toHaveText("Fell tree");
  // Felling makes no logs yet, so only its time floats up.
  await expect(floats(page)).toHaveCount(1);
  await expect(floatText(page, "−35 min")).toHaveCount(1);
  await expect(floats(page).last().locator("span")).toHaveCount(1);
  await expect(floats(page)).toHaveClass(/rising/);
  await expect(floats(page)).toHaveCSS("pointer-events", "none");
  await expect(page.locator(".scene-labels")).toHaveAttribute("aria-hidden", "true");
  await expect(page.getByText("−35 min")).toHaveCount(0);
  // The pine topples before the felled tree shows. The game already records it.
  await expect(effects(page)).toHaveAttribute("data-effects", "fall");
  await expect(page.locator("#inspect")).toContainText("Felled tree");
  expect(await soundsStarted(page)).toBeGreaterThan(0);

  await page.clock.runFor(1000);
  await expect(effects(page)).toHaveAttribute("data-effects", "");
  await page.clock.runFor(1000);
  await expect(floats(page)).toHaveCount(0);

  await action(page, /^Limb and buck 2 logs · 90 min/);
  await expect(floatText(page, "+2 logs")).toHaveCount(1);
  await expect(floatText(page, "−90 min")).toHaveCount(1);
  await expect(effects(page)).toHaveAttribute("data-effects", "chips");
  await page.clock.runFor(1000);
  await expect(effects(page)).toHaveAttribute("data-effects", "");

  await action(page, /^Split 1 log/);
  await expect(floatText(page, "+3 firewood")).toHaveCount(1);
  await expect(floatText(page, "−105 min")).toHaveCount(1);
  await expect(effects(page)).toHaveAttribute("data-effects", "chips");
  await page.clock.runFor(1000);
  await expect(effects(page)).toHaveAttribute("data-effects", "");

  // Moving a load costs time but makes nothing.
  await action(page, /^Pick up logs/);
  await expect(floats(page).last().locator("span")).toHaveCount(1);
  await expect(floatText(page, "−1 min")).toHaveCount(1);
  // Walking stays quiet.
  await page.clock.runFor(2000);
  await walkTo(page, "J9");
  await expect(floats(page)).toHaveCount(0);
});

test("reduced motion shows gains statically and skips the tree and chips", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await pausedClock(page);
  await page.goto("/");
  await walkTo(page, "I9");
  await action(page, /^Fell tree/);
  await expect(floatText(page, "−35 min")).toHaveCount(1);
  await expect(floats(page)).not.toHaveClass(/rising/);
  await expect(floats(page)).toHaveCSS("animation-name", "none");
  await expect(effects(page)).toHaveAttribute("data-effects", "");
  await action(page, /^Limb and buck 2 logs · 90 min/);
  await expect(floatText(page, "+2 logs")).toHaveCount(1);
  await expect(effects(page)).toHaveAttribute("data-effects", "");
  await action(page, /^Split 1 log/);
  await expect(effects(page)).toHaveAttribute("data-effects", "");
});

test("filling the drinking pail shows the water gained and leaving it at camp shows only time", async ({
  page,
}) => {
  await pausedClock(page);
  await page.goto("/");
  await action(page, /^Pitch tent/);
  await walkTo(page, "L12");
  await action(page, /^Fill drinking pail/);
  await expect(floatText(page, "+4 water")).toHaveCount(1);
  await walkTo(page, "L11");
  await action(page, /^Set down drinking pail/);
  const transfer = floats(page).last().locator("span");
  await expect(transfer).toHaveCount(1);
  await expect(transfer).toHaveAttribute("data-text", "−1 min");
});

test("labour makes no sound while muted", async ({ page }) => {
  await spyOnAudio(page);
  // Hold the float in place; on slow software WebGL it could expire before the check.
  await pausedClock(page);
  await page.goto("/");
  const sounds = page.getByRole("button", { name: "Game sounds" });
  await expect(sounds).toHaveAttribute("aria-pressed", "true");
  await sounds.click();
  await expect(sounds).toHaveAttribute("aria-pressed", "false");
  await walkTo(page, "I9");
  await fellTree(page);
  await expect(floatText(page, "+2 logs")).toHaveCount(1);
  await action(page, /^Split 1 log/);
  await action(page, /^Pick up logs/);
  await action(page, /^Set down log/);
  expect(await soundsStarted(page)).toBe(0);
  // The setting persists for the next visit.
  await page.reload();
  await expect(sounds).toHaveAttribute("aria-pressed", "false");
  await walkTo(page, "I9");
  await action(page, /^Fell tree/);
  expect(await soundsStarted(page)).toBe(0);
});

async function lightCabinHearth(page: Page) {
  await startFromSave(
    page,
    (home) => {
      home.cabins = [cabinRecord(5)];
    },
    "/?rules=quick",
  );
  await walkTo(page, "I9");
  await fellTree(page);
  await action(page, /^Split 1 log/);
  await action(page, /^Pick up firewood/);
  await walkTo(page, "P9");
  await action(page, /^Add firewood/);
  await action(page, /^Light hearth/);
  await expect(page.locator("#inspect")).toContainText("Lit");
  expect((await hearth(page))[0]).toBeGreaterThan(0);
  if (process.env.CABIN_TRACK_REVIEW) {
    await setCamera(page, { x: 11.5, z: 4.5, yaw: 0.15, pitch: 0.95, distance: 4 });
    await page
      .locator("canvas.scene-3d")
      .screenshot({ path: test.info().outputPath("inside.jpg") });
  }
  // The cutaway roof hides the chimney, so its smoke shows from outside.
  await expect(effects(page)).not.toHaveAttribute("data-effects", /smoke/);
  await page.keyboard.press("ArrowUp");
  await expect(page.locator("#message")).toHaveText("Walked to the clearing");
}

test("a lit hearth smokes, and from sundown lights the ground with a point light", async ({
  page,
}) => {
  // This test watches the animation, so it opts out of the suite's reduced motion.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await lightCabinHearth(page);
  await expect(effects(page)).toHaveAttribute("data-effects", "smoke");
  expect(await hearth(page)).toEqual([0]);
  await rewriteHomestead(page, (home) => {
    home.daylight = 1;
  });
  await expect(effects(page)).toHaveAttribute("data-effects", "glow smoke");
  const [glow] = await hearth(page);
  expect(glow).toBeGreaterThan(3);
  if (process.env.CABIN_TRACK_REVIEW) {
    await setCamera(page, { x: 11.5, z: 4.5, yaw: 0.5, pitch: 0.48, distance: 6 });
    await page.locator("canvas.scene-3d").screenshot({ path: test.info().outputPath("dusk.jpg") });
  }
  await rewriteHomestead(page, (home) => {
    home.cabins[0].hearth = { fuel: 0, lit: false };
  });
  await expect.poll(() => hearth(page)).toEqual([]);
  await expect(effects(page)).not.toHaveAttribute("data-effects", /smoke|glow/);
});

test("reduced motion keeps the hearth light steady and shows no smoke", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await lightCabinHearth(page);
  await expect(effects(page)).toHaveAttribute("data-effects", "");
  await rewriteHomestead(page, (home) => {
    home.daylight = 1;
  });
  await expect(effects(page)).toHaveAttribute("data-effects", "glow");
  expect((await hearth(page))[0]).toBeCloseTo(4, 1);
});

test("map labels stay on their spots as the camera moves and hide behind it", async ({ page }) => {
  await page.goto("/");
  // The map shows no grid letters or numbers (#85).
  await expect(page.locator(".scene-labels .map-label.coordinate")).toHaveCount(0);
  const river = mapLabel(page, "RIVER");
  await expect(river).toBeVisible();
  const centre = async () => {
    const box = await river.boundingBox();
    return box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : { x: 0, y: 0 };
  };
  // The label's centre sits on the river bank, where it is pinned.
  const pinnedThere = async () => {
    const [at, spot] = [await centre(), await screenAt(page, 14, 8.65)];
    return Math.hypot(at.x - spot.x, at.y - spot.y);
  };
  await expect.poll(pinnedThere).toBeLessThan(2);
  const before = await centre();
  await setCamera(page, { x: 12, z: 7, yaw: 0.9, pitch: 1.1, distance: 12 });
  await expect.poll(pinnedThere).toBeLessThan(2);
  const after = await centre();
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(40);

  // Close over the north rows and looking north, the river bank lies behind the camera.
  await setCamera(page, { x: 8, z: 1, yaw: 0, pitch: 0.3, distance: 3 });
  await expect(river).toBeHidden();
  await page.keyboard.press("Home");
  await expect(river).toBeVisible();
});

test("switching to reduced motion during a fall reveals the harvest immediately", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await pausedClock(page);
  await page.goto("/");
  await walkTo(page, "I9");
  await action(page, /^Fell tree/);
  await expect(effects(page)).toHaveAttribute("data-effects", "fall");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.runFor(160);
  await expect(effects(page)).toHaveAttribute("data-effects", "");
  await expect(page.locator("#inspect")).toContainText("Felled tree");
  await action(page, /^Limb and buck 2 logs/);
  await expect(floatText(page, "+2 logs")).toHaveCount(1);
  await expect(effects(page)).toHaveAttribute("data-effects", "");
});

if (process.env.CABIN_WIND_REVIEW)
  test("woodland motion review", async ({ page }, info) => {
    const errors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await pausedClock(page);
    await page.goto("/");
    await walkTo(page, "I9");
    const capture = async (name: string) =>
      page.screenshot({ path: info.outputPath(`${name}.png`) });
    await capture("standing");
    await action(page, /^Fell tree/);
    await page.clock.runFor(480);
    await capture("fall");
    await page.clock.runFor(950);
    await capture("felled");
    await action(page, /^Limb and buck 2 logs/);
    await page.clock.runFor(1000);
    await capture("stump");
    expect(errors).toEqual([]);
  });
