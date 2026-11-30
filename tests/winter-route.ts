import { expect, type Page } from "@playwright/test";
import { action, look, walkTo } from "./controls";

// First winter runs 72 days, so tests start mid-campaign from an edited save rather than
// playing every day. Day 1 is 11 October 1750, winter begins on day 52 (1 December), the rain
// falls on day 36 (15 November), the cold spell on day 70 (19 December) and the thaw comes on
// day 73, after 21 December.
export const day = { rain: 36, winter: 52, coldSpell: 70, last: 72, thaw: 73 };
export const campaignKey = "the-cabin.first-winter";

type Point = { x: number; y: number };
export interface Site {
  kind: string;
  [field: string]: unknown;
}
export interface Plot {
  site?: Site | null;
  timber: string | null;
  stock: Record<string, number>;
}
export interface Home {
  spring: { day: number; seeds: { turnip: number; squash: number } };
  rules?: string;
  daylight: number;
  position: Point;
  selected: Point;
  plots: Plot[];
  load: Record<string, number>;
  cabins: unknown[];
  tent?: unknown;
}
export interface CampaignSave {
  calendar?: string;
  market: { homestead: Home; coins: number; foodStock?: number; trapChecked?: boolean };
  rations?: { hungry: boolean; thirsty: boolean };
  unheated?: boolean;
}

/** A tile code such as "K4" as a point. */
export const at = (code: string): Point => ({
  x: code.charCodeAt(0) - 65,
  y: Number(code.slice(1)) - 1,
});
export const plotAt = (home: Home, code: string) => {
  const { x, y } = at(code);
  return home.plots[y * 16 + x];
};
export const k4 = at("K4");

/** Put the settler on a tile. */
export function standAt(home: Home, code: string) {
  home.position = at(code);
  home.selected = at(code);
}

/** Move the save to `to`, with `daylight` minutes left before sunset. */
export function setDay(home: Home, to: number, daylight = 300) {
  home.spring.day = to;
  home.daylight = daylight;
}

/** A finished realistic cabin at K4 with `fuel` pieces in its hearth. */
export function finishedCabin(home: Home, fuel = 0, lit = false) {
  home.cabins = [
    {
      origin: k4,
      facing: "south",
      rules: "realistic",
      delivered: { logs: 40, stone: 20 },
      stage: 5,
      hearth: { fuel, lit },
    },
  ];
}

/** A finished realistic pantry holding `meals` portions and `drinks` water. */
export function finishedPantry(home: Home, code = "F6", meals = 0, drinks = 0) {
  plotAt(home, code).site = {
    kind: "Pantry",
    rules: "realistic",
    delivered: 6,
    complete: true,
    stored: meals,
    water: drinks,
  };
}

/** A finished realistic covered woodpile holding `pieces` of dry firewood. */
export function finishedWoodpile(home: Home, code = "H6", pieces = 0) {
  plotAt(home, code).site = {
    kind: "Covered woodpile",
    rules: "realistic",
    delivered: 3,
    complete: true,
    stored: pieces,
  };
}

/**
 * Open a fresh First winter, save it, let `edit` rewrite the save and reload into it. Without
 * `edit` the fresh campaign is left as it opened.
 */
export async function openWinter(page: Page, edit?: (save: CampaignSave) => void) {
  await page.goto("/?scenario=winter");
  await expect(page.locator("#objective")).toContainText("thaw");
  if (edit) await editSave(page, edit);
}

/** Save the campaign in play, let `edit` rewrite the save and reload into it. */
export async function editSave(page: Page, edit: (save: CampaignSave) => void) {
  await action(page, /^Save First winter/);
  const text = await page.evaluate((key) => localStorage.getItem(key), campaignKey);
  const saved: CampaignSave = JSON.parse(text ?? "{}");
  edit(saved);
  await page.evaluate(
    ([key, value]) => localStorage.setItem(key, value),
    [campaignKey, JSON.stringify(saved)],
  );
  await page.reload();
  await expect(page.locator("#objective")).toContainText("thaw");
}

/** Check the price on the control against the visible daylight clock. */
export async function spendDaylight(page: Page, name: RegExp, minutes: number) {
  const clock = page.locator("#clock");
  const match = /^(\d+)h (\d+)m$/.exec((await clock.textContent()) ?? "");
  if (!match) throw Error("Expected a daylight clock in hours and minutes");
  const remaining = Number(match[1]) * 60 + Number(match[2]) - minutes;
  const control = page.getByRole("button", { name });
  await expect(control).toContainText(`· ${minutes} min`);
  await control.click();
  await expect(clock).toHaveText(
    `${Math.floor(remaining / 60)}h ${String(remaining % 60).padStart(2, "0")}m`,
  );
}

export const rest = (page: Page) => action(page, /^Rest until tomorrow/);
export const restWeek = (page: Page) => action(page, /^Rest (a week|until the thaw)/);

/**
 * From 30 November in a finished cabin with a lit hearth, a stocked pantry and enough firewood,
 * rest a week at a time through the 21 winter nights and the cold spell to the thaw.
 */
export async function winterToThaw(page: Page, meals: number) {
  const calendar = page.locator("#calendar");
  const message = page.locator("#message");
  const night = page.locator("#night");
  await expect(calendar).toContainText(
    `Autumn · Day ${day.winter - 1} · Winter begins 1 December, in 1 day`,
  );
  await restWeek(page);
  // The rest stops at the first winter dawn.
  await expect(calendar).toContainText(`Winter · Day ${day.winter}`);
  await expect(message).toContainText("Winter · 1 December");
  await expect(night).toContainText(`${meals} meals`);
  await restWeek(page);
  await expect(calendar).toContainText(`Day ${day.winter + 7}`);
  await expect(message).toHaveText("Rested until 8 December.");
  await expect(night).toContainText(`${meals - 7} meals`);
  await restWeek(page);
  await expect(calendar).toContainText(`Day ${day.winter + 14}`);
  // The rest stops at dawn on the cold spell, four nights on.
  await restWeek(page);
  await expect(calendar).toContainText(`Day ${day.coldSpell}`);
  await expect(calendar).toContainText("Cold spell tonight");
  await expect(message).toHaveText("Cold spell tonight · The hearth needs 2 firewood tonight.");
  await expect(night).toContainText("2 firewood tonight (1 extra)");
  await expect(night).toContainText(`${meals - 18} meals`);
  await expect.poll(async () => (await look(page)).weather).toBe("Cold spell");
  await restWeek(page);
  await expect(page.getByRole("heading", { name: "Spring thaw" })).toBeVisible();
  await expect.poll(async () => (await look(page)).season).toBe("Thaw");
}

/** Walk to the stream and fill the pack with water. */
export async function drawWater(page: Page, loads = 2) {
  await walkTo(page, "G7");
  for (let i = 0; i < loads; i++) await action(page, /^Draw stream water/);
}
