import { expect, test } from "@playwright/test";
import {
  action,
  cameraOf,
  chooseBuilding,
  pausedClock,
  setCamera,
  soundState,
  standAt,
  takeSounds,
  walkTo,
} from "./controls";
import { day, finishedCabin, openWinter, setDay } from "./winter-route";

// The sound panel: mute plus master, wilderness and labour volumes, read through the page and
// the named-sound hook.

test("muting with the first click keeps a waiting cue for after unmuting", async ({ page }) => {
  await pausedClock(page);
  await openWinter(page, ({ market }) => {
    setDay(market.homestead, day.winter);
    finishedCabin(market.homestead);
    standAt(market.homestead, "P9");
  });
  await expect(page.locator("#calendar")).toContainText("Winter");
  await takeSounds(page);
  const sounds = page.getByRole("button", { name: "Game sounds" });
  await sounds.click();
  await expect(sounds).toHaveAttribute("aria-pressed", "false");
  const muted = (await takeSounds(page)).filter(({ group }) => group === "cues");
  for (const cue of muted) expect(cue).toMatchObject({ audible: false });
  await sounds.click();
  await expect(sounds).toHaveAttribute("aria-pressed", "true");
  expect(await soundState(page)).toMatchObject({ started: true, muted: false });
  expect(await takeSounds(page)).toMatchObject([{ name: "cue-winter", audible: true }]);
});

test("each volume survives a reload", async ({ page }) => {
  await pausedClock(page);
  await page.goto("/");
  const levels = page.getByRole("button", { name: "Sound volumes" });
  await expect(levels).toHaveAttribute("aria-expanded", "false");
  await levels.click();
  await expect(levels).toHaveAttribute("aria-expanded", "true");
  const master = page.getByRole("slider", { name: "Master volume" });
  const wilderness = page.getByRole("slider", { name: "Wilderness volume" });
  const labour = page.getByRole("slider", { name: "Labour volume" });
  for (const slider of [master, wilderness, labour]) await expect(slider).toHaveValue("100");
  await master.fill("80");
  await wilderness.fill("40");
  await labour.fill("60");
  expect(await soundState(page)).toMatchObject({
    volumes: { master: 0.8, wilderness: 0.4, labour: 0.6 },
  });
  await page.reload();
  await page.getByRole("button", { name: "Sound volumes" }).click();
  await expect(master).toHaveValue("80");
  await expect(wilderness).toHaveValue("40");
  await expect(labour).toHaveValue("60");
  expect(await soundState(page)).toMatchObject({
    volumes: { master: 0.8, wilderness: 0.4, labour: 0.6 },
  });
});

test("a browser with only the old mute preference saved starts muted", async ({ page }) => {
  await pausedClock(page);
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.clear();
    localStorage.setItem("the-cabin.muted", "true");
  });
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Game sounds" })).toHaveAttribute(
    "aria-pressed",
    "false",
  );
  expect(await soundState(page)).toMatchObject({
    muted: true,
    volumes: { master: 1, wilderness: 1, labour: 1 },
  });
});

test("the panel works from the keyboard", async ({ page }) => {
  await pausedClock(page);
  await page.goto("/");
  const levels = page.getByRole("button", { name: "Sound volumes" });
  await levels.focus();
  await page.keyboard.press("Enter");
  await expect(levels).toHaveAttribute("aria-expanded", "true");
  const group = page.getByRole("group", { name: "Volumes" });
  await expect(group).toBeVisible();
  const wilderness = group.getByRole("slider", { name: "Wilderness volume" });
  await wilderness.focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(wilderness).toHaveValue("90");
  await expect(wilderness).toHaveAttribute("aria-valuetext", "90%");
  expect((await soundState(page)).volumes).toMatchObject({ wilderness: 0.9 });
  await page.keyboard.press("Escape");
  await expect(group).toBeHidden();
  await expect(levels).toBeFocused();
  await expect(levels).toHaveAttribute("aria-expanded", "false");
});

test("keys on the volume panel stay with the panel, not the map or the build menu", async ({
  page,
}) => {
  await pausedClock(page);
  await page.goto("/");
  await action(page, /^Build menu/);
  await chooseBuilding(page, "Garden");
  await expect(page.locator("#placement-controls")).toBeVisible();
  await page.getByRole("button", { name: "Sound volumes" }).click();
  const master = page.getByRole("slider", { name: "Master volume" });
  await master.focus();

  // Home, End and the page keys move the slider; the camera stays where it was.
  await setCamera(page, { x: 3, z: 3, distance: 12 });
  const camera = await cameraOf(page);
  await page.keyboard.press("Home");
  await expect(master).toHaveValue("0");
  await page.keyboard.press("End");
  await page.keyboard.press("PageDown");
  await page.keyboard.press("PageUp");
  await expect(master).toHaveValue("100");
  expect(await cameraOf(page)).toEqual(camera);

  // Escape closes the panel and leaves the garden placement in hand.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("group", { name: "Volumes" })).toBeHidden();
  await expect(page.locator("#placement-controls")).toBeVisible();
});

test("mute silences every group whatever the volumes are", async ({ page }) => {
  await pausedClock(page);
  await page.goto("/");
  await page.locator("#calendar").click();
  await page.getByRole("button", { name: "Sound volumes" }).click();
  await page.getByRole("slider", { name: "Master volume" }).fill("50");
  await page.getByRole("slider", { name: "Wilderness volume" }).fill("80");
  await page.getByRole("slider", { name: "Labour volume" }).fill("30");
  const heard = async () => (await soundState(page)).heard;
  expect(await heard()).toEqual({ wilderness: 0.4, labour: 0.15, cues: 0.5 });
  await page.getByRole("button", { name: "Game sounds" }).click();
  expect(await heard()).toEqual({ wilderness: 0, labour: 0, cues: 0 });
  await page.getByRole("slider", { name: "Labour volume" }).fill("100");
  expect(await heard()).toEqual({ wilderness: 0, labour: 0, cues: 0 });
  await takeSounds(page);
  await walkTo(page, "I9");
  await action(page, /^Fell tree/);
  for (const sound of await takeSounds(page))
    expect(sound).toMatchObject({ muted: true, audible: false });
});

test("the wilderness dips while a labour sound plays", async ({ page }) => {
  await pausedClock(page);
  await page.goto("/");
  await page.locator("#calendar").click();
  await walkTo(page, "I9");
  await page.clock.runFor(5000);
  expect(await soundState(page)).toMatchObject({ wildernessDip: 1, heard: { wilderness: 1 } });
  await takeSounds(page);
  await action(page, /^Fell tree/);
  expect(await takeSounds(page)).toContainEqual(
    expect.objectContaining({ name: "axe-fell", audible: true }),
  );
  const dipped = await soundState(page);
  expect(dipped.wildernessDip).toBeLessThan(1);
  expect(dipped.wildernessDip).toBeGreaterThanOrEqual(0.6);
  expect(dipped.heard.wilderness).toBe(dipped.wildernessDip);
  expect(dipped.heard.labour).toBe(1);
  await page.clock.runFor(10_000);
  expect(await soundState(page)).toMatchObject({ wildernessDip: 1 });
});
