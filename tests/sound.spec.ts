import { expect, type Page, test } from "@playwright/test";
import {
  action,
  at,
  cabinRecord,
  fellTree,
  pausedClock,
  setCamera,
  type SoundRequest,
  soundState,
  standAt,
  startFromSave,
  takeSounds,
  walkTo,
} from "./controls";
import { day, finishedCabin, openWinter, setDay } from "./winter-route";

// The sound module, read through its named-sound hook. Tests never count audio nodes.

/** The labour sounds requested since the last read. */
const labour = async (page: Page) =>
  (await takeSounds(page)).filter(({ group }) => group === "labour");

/** Labour sound names with repeated strikes and the settler's breath folded away. */
const strikes = (sounds: SoundRequest[]) =>
  sounds
    .map(({ name }) => name)
    .filter((name) => name !== "settler-breath")
    .filter((name, i, names) => name !== names[i - 1]);

test("felling, bucking, splitting, setting down and lighting a hearth each name their sound", async ({
  page,
}) => {
  await pausedClock(page);
  await startFromSave(
    page,
    (home) => {
      home.cabins = [cabinRecord(5)];
    },
    "/?rules=quick",
  );
  await walkTo(page, "I9");
  await takeSounds(page);
  await action(page, /^Fell tree/);
  const [fell] = await labour(page);
  expect(fell).toMatchObject({ name: "axe-fell", group: "labour", muted: false, audible: true });
  await action(page, /^Limb and buck 2 logs · 90 min/);
  await action(page, /^Split 1 log/);
  await action(page, /^Pick up logs/);
  await action(page, /^Set down log/);
  expect(strikes(await labour(page))).toEqual([
    "axe-buck",
    "work-done",
    "maul-split",
    "set-down-logs",
  ]);
  await action(page, /^Pick up firewood/);
  await walkTo(page, "P9");
  await action(page, /^Add firewood/);
  await takeSounds(page);
  await action(page, /^Light hearth/);
  expect(await labour(page)).toMatchObject([{ name: "hearth-catch", group: "labour" }]);
});

test("repeated hits vary, and labour pans with its place before the camera", async ({ page }) => {
  await pausedClock(page);
  await page.goto("/");
  await walkTo(page, "I9");
  await fellTree(page);
  const i9 = at("I9");
  await setCamera(page, { x: i9.x + 0.5, z: i9.y + 0.5, yaw: 0, distance: 10 });
  await takeSounds(page);
  await action(page, /^Pick up logs/);
  await action(page, /^Set down log/);
  const [first] = await labour(page);
  expect(Math.abs(first.pan)).toBeLessThan(0.2);
  // Look at ground to the west, so the work at I9 sounds from the right and further off.
  await setCamera(page, { x: i9.x - 5.5, z: i9.y + 0.5, yaw: 0, distance: 10 });
  await action(page, /^Pick up logs/);
  await action(page, /^Set down log/);
  const [second] = await labour(page);
  expect(second.name).toBe(first.name);
  expect([second.pitch, second.delay]).not.toEqual([first.pitch, first.delay]);
  expect(second.pan).toBeGreaterThan(0.3);
  expect(second.distance).toBeLessThan(first.distance);
});

test("muted labour is reported but silent, and the setting survives a reload", async ({ page }) => {
  await pausedClock(page);
  await page.goto("/");
  const sounds = page.getByRole("button", { name: "Game sounds" });
  await expect(sounds).toHaveAttribute("aria-pressed", "true");
  await sounds.click();
  await expect(sounds).toHaveAttribute("aria-pressed", "false");
  await walkTo(page, "I9");
  await fellTree(page);
  await action(page, /^Split 1 log/);
  const heard = await labour(page);
  expect(strikes(heard)).toEqual([
    "footsteps-leaves",
    "axe-fell",
    "axe-buck",
    "work-done",
    "maul-split",
  ]);
  for (const sound of heard) expect(sound).toMatchObject({ muted: true, audible: false });
  await page.reload();
  await expect(sounds).toHaveAttribute("aria-pressed", "false");
  expect((await soundState(page)).muted).toBe(true);
  await walkTo(page, "I9");
  await takeSounds(page);
  await action(page, /^Fell tree/);
  expect(await labour(page)).toMatchObject([{ name: "axe-fell", muted: true, audible: false }]);
});

test("nothing is audible before the first interaction, and a hidden tab pauses audio", async ({
  page,
}) => {
  await pausedClock(page);
  await openWinter(page, ({ market }) => {
    setDay(market.homestead, day.winter);
    finishedCabin(market.homestead);
    standAt(market.homestead, "P9");
  });
  // The reload opens in winter without any click or key press yet.
  await expect(page.locator("#calendar")).toContainText("Winter");
  expect(await soundState(page)).toMatchObject({ started: false });
  const before = await takeSounds(page);
  expect(before.map(({ name }) => name)).toEqual(["cue-winter"]);
  expect(before[0]).toMatchObject({ group: "cues", muted: false, audible: false });

  // The first click unlocks audio and plays the waiting cue.
  await page.locator("#calendar").click();
  await expect.poll(() => soundState(page)).toMatchObject({ started: true, paused: false });
  expect(await takeSounds(page)).toMatchObject([{ name: "cue-winter", audible: true }]);

  const visibility = (state: "hidden" | "visible") =>
    page.evaluate((state) => {
      Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    }, state);
  await visibility("hidden");
  await expect.poll(() => soundState(page)).toMatchObject({ paused: true });
  await visibility("visible");
  await expect.poll(() => soundState(page)).toMatchObject({ paused: false });
});
