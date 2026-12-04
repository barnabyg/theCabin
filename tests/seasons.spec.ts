import { expect, test, type Page } from "@playwright/test";
import { look, plotAt, standAt } from "./controls";
import { day, finishedCabin, finishedPantry, openWinter, restWeek } from "./winter-route";

/** Rest a week at a time until the calendar shows `text`, as the rest stops on each change. */
async function restUntil(page: Page, text: string, weeks: number) {
  const calendar = page.locator("#calendar");
  for (let week = 0; week < weeks; week++) await restWeek(page);
  await expect(calendar).toContainText(text);
}

for (const muted of [false, true]) {
  test(`seasonal clearing and weather warnings with sound ${muted ? "off" : "on"}`, async ({
    page,
  }) => {
    // A homestead ready for winter on 11 October, so a week's rest runs to each change.
    await openWinter(page, ({ market }) => {
      const home = market.homestead;
      finishedCabin(home, day.winter - 1 + 22, true);
      finishedPantry(home, "K11", 21, 21);
      Object.assign(plotAt(home, "P9").stock, { food: day.winter - 1, water: day.winter - 1 });
      standAt(home, "P9");
    });
    const sounds = page.getByRole("button", { name: "Game sounds" });
    await expect(sounds).toHaveAttribute("aria-pressed", "true");
    const played = await page.evaluateHandle(() => {
      const clips: string[] = [];
      document.addEventListener(
        "playing",
        (event) => {
          const media = event.target;
          if (media instanceof HTMLAudioElement && !media.muted && media.volume > 0) {
            clips.push(media.currentSrc);
          }
        },
        true,
      );
      return clips;
    });
    if (muted) await sounds.click();
    const expectClips = (count: number) =>
      expect.poll(async () => new Set(await played.jsonValue()).size).toBe(muted ? 0 : count);
    const season = async () => (await look(page)).season;
    // The campaign opens in autumn, which has no cue of its own.
    await expect(page.locator("#calendar")).toContainText("Autumn · Day 1");
    await expect.poll(season).toBe("Autumn");
    // The rest stops at dawn on the rain day, 15 November, five weeks on.
    await restUntil(page, `Day ${day.rain}`, 5);
    await expect(page.locator("#calendar")).toContainText("Rain tonight");
    await expect(page.locator("#night")).toContainText(/will spoil.*covered woodpile/);
    await expect(page.locator("#message")).toHaveText("Rain tonight · Cover your firewood.");
    expect((await look(page)).rain).toBe(true);
    await expectClips(1);
    await restUntil(page, `Winter · Day ${day.winter}`, 3);
    await expect.poll(season).toBe("Winter");
    await expectClips(2);
    await restUntil(page, "Cold spell", 3);
    await expect(page.locator("#calendar")).toContainText(`Day ${day.coldSpell}`);
    await expect(page.locator("#night")).toContainText(/2 firewood tonight/);
    await expectClips(3);
    await restWeek(page);
    await expect(page.getByRole("heading", { name: "Spring thaw" })).toBeVisible();
    await expect.poll(season).toBe("Thaw");
    await expectClips(4);
    if (muted) {
      await page.reload();
      await expect(sounds).toHaveAttribute("aria-pressed", "false");
    }
  });
}
