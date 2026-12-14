import { expect, test, type Page } from "@playwright/test";
import { look, plotAt, type SoundRequest, standAt, takeSounds } from "./controls";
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
    if (muted) await sounds.click();
    // Each change requests its named cue once; muted cues are reported but stay silent.
    const cues: SoundRequest[] = [];
    const expected: string[] = [];
    const expectCue = async (name: string) => {
      expected.push(name);
      cues.push(...(await takeSounds(page)).filter(({ group }) => group === "cues"));
      expect(cues.map((cue) => cue.name)).toEqual(expected);
      for (const cue of cues) expect(cue).toMatchObject({ muted, audible: !muted });
    };
    const season = async () => (await look(page)).season;
    // The campaign opens in autumn, whose cue waits for the first interaction.
    await expect(page.locator("#calendar")).toContainText("Autumn · Day 1");
    await expect.poll(season).toBe("Autumn");
    await page.locator("#calendar").click();
    const opening = (await takeSounds(page)).filter(({ group }) => group === "cues");
    expect(opening.at(-1)).toMatchObject({ name: "cue-autumn", muted, audible: !muted });
    // The rest stops at dawn on the rain day, 15 November, five weeks on.
    await restUntil(page, `Day ${day.rain}`, 5);
    await expect(page.locator("#calendar")).toContainText("Rain tonight");
    await expect(page.locator("#night")).toContainText(/will spoil.*covered woodpile/);
    await expect(page.locator("#message")).toHaveText("Rain tonight · Cover your firewood.");
    expect((await look(page)).rain).toBe(true);
    await expectCue("cue-rain");
    // The day after the rain turns back to autumn, with its cue.
    expected.push("cue-autumn");
    await restUntil(page, `Winter · Day ${day.winter}`, 3);
    await expect.poll(season).toBe("Winter");
    await expectCue("cue-winter");
    await restUntil(page, "Cold spell", 3);
    await expect(page.locator("#calendar")).toContainText(`Day ${day.coldSpell}`);
    await expect(page.locator("#night")).toContainText(/2 firewood tonight/);
    await expectCue("cue-cold");
    await restWeek(page);
    await expect(page.getByRole("heading", { name: "Spring thaw" })).toBeVisible();
    await expect.poll(season).toBe("Thaw");
    await expectCue("cue-thaw");
    if (muted) {
      await page.reload();
      await expect(sounds).toHaveAttribute("aria-pressed", "false");
    }
  });
}
