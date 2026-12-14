import { expect, test } from "@playwright/test";
import { pausedClock, soundState, standAt, takeSounds } from "./controls";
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
