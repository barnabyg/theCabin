import {
  loadedStepFor,
  stepMinutes,
  room,
  streamBank,
  type Homestead,
  type Job,
  type Plot,
  type Stock,
} from "./world";
import type { Spring } from "./spring";

export const sowingMinutes = 4;
export interface CropRule {
  name: string;
  /** Days of growth to harvest. */
  days: number;
  /** Food portions the bed yields. */
  yield: number;
}
export const crops = {
  turnip: { name: "Turnip", days: 2, yield: 2 },
  squash: { name: "Squash", days: 4, yield: 6 },
};
export type Variety = keyof typeof crops;

/**
 * How a scenario's crops grow. Without `moistDays` a crop grows one day for each day it is
 * watered, as in First harvest's few spring days. With it, a watering keeps the bed moist for
 * that many days and the crop grows every moist day, so a long season needs tending about once
 * a week rather than every day.
 */
export interface Growing {
  crops: Record<Variety, CropRule>;
  moistDays?: number;
}
export const springGrowing: Growing = { crops };
/**
 * First winter's autumn garden. An early turnip sown in mid-October takes about 45 days, so a
 * bed sown in the campaign's first week can be lifted before 1 December, and a 2 m bed gives
 * about 16 kg of roots: eight winter meals. A watering and weeding keeps the bed growing for a
 * week. Winter squash needs about 100 frost-free days, more than an autumn sowing gets, so the
 * merchant sells none; the rule only grows squash carried over from older saves.
 */
export const autumnGrowing: Growing = {
  crops: {
    turnip: { name: "Turnip", days: 45, yield: 8 },
    squash: { name: "Squash", days: 100, yield: 12 },
  },
  moistDays: 7,
};

export interface Garden {
  kind: "Garden";
  /**
   * `days` of growth so far and whether the bed was watered today. Under a weekly-tending rule,
   * `moist` counts the days the last watering still covers.
   */
  crop?: { variety: Variety; days: number; watered: boolean; moist?: number };
}

function waterCrop(crop: NonNullable<Garden["crop"]>, growing: Growing) {
  crop.watered = true;
  if (growing.moistDays) crop.moist = growing.moistDays;
}

export function growGardens(plots: Plot[], growing: Growing = springGrowing, rain = false) {
  for (const { site } of plots) {
    if (site?.kind !== "Garden") continue;
    const crop = site.crop;
    if (!crop) continue;
    if (rain) waterCrop(crop, growing);
    if (growing.moistDays) {
      if (crop.moist && crop.days < growing.crops[crop.variety].days) crop.days++;
      crop.moist = Math.max(0, (crop.moist ?? 0) - 1);
      crop.watered = false;
    } else if (crop.watered) {
      crop.days++;
      crop.watered = false;
    }
  }
}

/** Whether a crop has grown enough to harvest. */
export const cropReady = (crop: NonNullable<Garden["crop"]>, growing: Growing) =>
  crop.days >= growing.crops[crop.variety].days;

/** A crop's growth on First harvest's scale of watered days, for drawing it. */
export function drawnDays(crop: NonNullable<Garden["crop"]>) {
  const growing = crop.moist === undefined ? springGrowing : autumnGrowing;
  return (crop.days * crops[crop.variety].days) / growing.crops[crop.variety].days;
}

export function gardenNotes(garden: Garden, spring: Spring): string[] {
  const { growing } = spring;
  const crop = garden.crop;
  if (!crop)
    return (Object.keys(growing.crops) as Variety[]).map((v) => {
      const rule = growing.crops[v];
      const care = growing.moistDays
        ? `${rule.days} growing days · 1 water keeps it moist ${growing.moistDays} days`
        : `${rule.days} watered days · 1 water per day`;
      return `${rule.name} · ${spring.seeds[v]} seeds · ${care} · ${rule.yield} food`;
    });
  const rule = growing.crops[crop.variety];
  if (!growing.moistDays)
    return [
      `${rule.name} · ${crop.days}/${rule.days} watered days · ${cropReady(crop, growing) ? "Ready to harvest" : crop.watered ? "Watered today" : "Needs 1 water"}`,
    ];
  const moist = crop.moist ?? 0;
  const state = cropReady(crop, growing)
    ? "Ready to harvest"
    : crop.watered
      ? `Watered today · Moist ${moist} days`
      : moist
        ? `Moist ${moist} more ${moist === 1 ? "day" : "days"}`
        : "Dry · Needs 1 water to grow";
  return [`${rule.name} · ${crop.days}/${rule.days} growing days · ${state}`];
}

export function drawWater(load: Stock, label: string): Job {
  return {
    label,
    paceAfter: loadedStepFor("wateringCan"),
    minutes: 2,
    enabled: room(load, "wateringCan") > 0,
    reason: load.wateringCan ? "Watering can full" : "Set down your load",
    run: () => {
      load.wateringCan++;
    },
  };
}

export function springJobs(game: Homestead, spring: Spring, sowingOpen = true): Job[] {
  const { growing } = spring;
  const plot = game.plot(game.position);
  const jobs: Job[] = [];
  if (streamBank(game.position))
    jobs.push({
      ...drawWater(game.load, "Fill watering can at stream"),
      rightClick: "when-standing-here",
    });
  const site = plot.site;
  if (site?.kind !== "Garden") return jobs;
  const crop = site.crop;
  if (!crop) {
    for (const v of Object.keys(growing.crops) as Variety[])
      jobs.push({
        label: `Sow ${v}`,
        minutes: sowingMinutes,
        enabled: sowingOpen && spring.seeds[v] > 0,
        reason: sowingOpen ? `No ${v} seed` : "Sowing closed",
        run: () => {
          spring.seeds[v]--;
          site.crop = { variety: v, days: 0, watered: false };
          if (growing.moistDays) site.crop.moist = 0;
        },
      });
  } else if (cropReady(crop, growing)) {
    jobs.push({
      label: `Harvest ${crop.variety}`,
      minutes: 4,
      run: () => {
        plot.stock.food += growing.crops[crop.variety].yield;
        delete site.crop;
      },
    });
  } else
    jobs.push({
      label: "Water crop",
      paceAfter: stepMinutes({ ...game.load, wateringCan: Math.max(0, game.load.wateringCan - 1) }),
      minutes: 2,
      enabled: !crop.watered && game.load.wateringCan > 0,
      reason: crop.watered ? "Watered today" : "Fill the watering can",
      run: () => {
        game.load.wateringCan--;
        waterCrop(crop, growing);
      },
    });
  return jobs;
}
