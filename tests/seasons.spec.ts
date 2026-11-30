import { expect, test, type Page } from "@playwright/test";
import { look } from "./controls";
import { finishedCabin, finishedPantry, openWinter, restWeek, standAt } from "./winter-route";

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
    // A homestead ready for winter on 1 September, so a week's rest runs to each change.
    await openWinter(page, ({ market }) => {
      const home = market.homestead;
      finishedCabin(home, 22, true);
      finishedPantry(home, "F6", 21, 21);
      standAt(home, "K4");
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
    await expect.poll(season).toBe("Summer");
    // Three weeks to the autumn equinox on 22 September. Autumn has no cue of its own.
    await restUntil(page, "Autumn · Day 22", 3);
    await expect(page.locator("#message")).toHaveText(
      "Autumn · 22 September. The leaves are turning.",
    );
    await expect.poll(season).toBe("Autumn");
    await expectClips(1);
    // The rest stops at dawn on the rain day, 15 November.
    await restUntil(page, "Day 76", 8);
    await expect(page.locator("#calendar")).toContainText("Rain tonight");
    await expect(page.locator("#night")).toContainText(/will spoil.*covered woodpile/);
    await expect(page.locator("#message")).toHaveText("Rain tonight · Cover your firewood.");
    expect((await look(page)).rain).toBe(true);
    await expectClips(2);
    await restUntil(page, "Winter · Day 92", 3);
    await expect.poll(season).toBe("Winter");
    await expectClips(3);
    await restUntil(page, "Cold spell", 3);
    await expect(page.locator("#calendar")).toContainText("Day 110");
    await expect(page.locator("#night")).toContainText(/2 firewood tonight/);
    await expectClips(4);
    await restWeek(page);
    await expect(page.getByRole("heading", { name: "Spring thaw" })).toBeVisible();
    await expect.poll(season).toBe("Thaw");
    await expectClips(5);
    if (muted) {
      await page.reload();
      await expect(sounds).toHaveAttribute("aria-pressed", "false");
    }
  });
}
