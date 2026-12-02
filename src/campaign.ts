import { plotTiles } from "./map-grid";
import { ordinaryNightFuel, soakExposedFirewood } from "./firewood";
import { autumnGrowing, crops, cropReady, growGardens, type Garden } from "./garden";
import { eveningMinutes, manualReturnSteps, nearestShelter, type WorkOrder } from "./haul";
import { pitchBlocked, tentMinutes } from "./tent";
import { Market, marketRules } from "./market";
import { burnFires, fireOf, isTent, nightFires, type Shelter, watchWarmth } from "./night";
import {
  autumnDrinks,
  autumnMeals,
  canForageAt,
  drinkingWaterSource,
  fillPailMinutes,
  forageMinutes,
  pailDrinks,
  pantryReserves,
  takeAutumnDrink,
  takeAutumnMeal,
  takeNightlyRations,
} from "./rations";
import {
  dateAfter,
  dateLabel,
  dateOf,
  dayLength,
  daylightOn,
  firstWinterDates,
  firstWinterDay,
  septemberStart,
  tenDayWinterAlmanac,
  winterAlmanac,
} from "./calendar";
import { Spring } from "./spring";
import { workBeforeRest } from "./work";
import {
  coordinate,
  distance,
  Homestead,
  land,
  minutes,
  quantity,
  type Job,
  type Point,
} from "./world";

export const campaignKey = "the-cabin.first-winter";
/** Day 1 is 11 October 1750, in autumn; winter from 1 December. */
export const winterDay = firstWinterDay(firstWinterDates.winter);
export const autumnRainDay = firstWinterDay(firstWinterDates.rain);
export const coldSpellDay = firstWinterDay(firstWinterDates.coldSpell);
/** 21 December, the last winter night. The thaw comes the morning after. */
export const finalDay = firstWinterDay(firstWinterDates.last);
/** The longest stretch one Rest a week command sleeps through. */
export const restWeekNights = 7;

export const fuelOn = (day: number) => ordinaryNightFuel * (day === coldSpellDay ? 2 : 1);
/**
 * Version 1 saves mark the calendar that began on 1 September with it. Version 1 saves without it
 * used the ten-day calendar. Version 2 saves use the calendar that begins on 11 October.
 */
const septemberMark = "90-day";
/** The last winter night, 21 December, counted from 1 on 1 September as version 1 saves count. */
const septemberFinalDay = finalDay - firstWinterDay(septemberStart) + 1;
/** The growing days autumn crops needed in version 1 saves. */
const septemberCropDays: Record<Crop["variety"], number> = { turnip: 60, squash: 100 };

export const shortDate = (day: number) => dateLabel(dateOf(winterAlmanac, day)).slice(0, -5);

type Crop = NonNullable<Garden["crop"]>;

const autumnSleepNotes = {
  rested: "You woke rested after a night by the fire.",
  exposed: "You slept outside.",
  coldTent: "Your tent was cold.",
  coldCabin: "Your cabin was cold.",
} as const;

export class Campaign {
  private autumnSleep?: keyof typeof autumnSleepNotes;
  private autumnHungry = false;
  private autumnThirsty = false;

  private get autumnLate() {
    return (
      !!this.autumnSleep &&
      (this.autumnSleep !== "rested" || this.autumnHungry || this.autumnThirsty)
    );
  }

  get dawnNote() {
    if (!this.autumnSleep) return undefined;
    if (!this.autumnLate) return autumnSleepNotes.rested;
    return [
      this.autumnSleep !== "rested" && autumnSleepNotes[this.autumnSleep],
      this.autumnHungry && "You missed a meal.",
      this.autumnThirsty && "You missed a drink.",
      "You woke an hour late.",
    ]
      .filter(Boolean)
      .join(" ");
  }

  constructor(readonly market: Market) {
    market.foodStock ??= marketRules.foodStock;
    market.trapChecked ??= false;
    market.spring.growing = autumnGrowing;
  }
  readonly rations = { hungry: false, thirsty: false };
  unheated = false;
  retreat: "hunger" | "thirst" | "cold" | undefined;

  get weatherTonight() {
    const day = this.market.spring.day;
    if (day === autumnRainDay) return "Rain";
    if (day === coldSpellDay) return "Cold spell";
    return undefined;
  }

  get fuelTonight() {
    return fuelOn(this.market.spring.day);
  }

  get shelter() {
    return this.market.inTown ? undefined : this.market.game.shelter;
  }

  get ended() {
    return !!this.retreat || this.market.spring.ended;
  }

  static start() {
    const spring = new Spring(finalDay);
    spring.seeds = { turnip: 0, squash: 0 };
    const game = new Homestead();
    game.plot(game.position).stock.food = 2;
    // The settler builds to the lone-settler recipe: weeks of work before winter.
    game.rules = "realistic";
    const market = new Market(game, spring);
    market.game.daylight = daylightOn(winterAlmanac, spring.day);
    market.coins = 4;
    market.seedStock = marketRules.autumnSeedStock;
    market.squashStock = 0;
    return new Campaign(market);
  }

  get season() {
    const day = this.market.spring.day;
    if (day > finalDay) return "Thaw";
    return day >= winterDay ? "Winter" : "Autumn";
  }

  /** Time to return to shelter, with an evening to prepare if tonight would be cold. */
  restWarning(
    job: Pick<Job, "minutes" | "kind" | "destination" | "paceAfter" | "campChange">,
    roadBack = 0,
  ) {
    if (!job.minutes) return;
    const game = this.market.game;
    const left = game.daylight - job.minutes;
    if (job.campChange && job.campChange !== "pack") {
      const fire = fireOf(this.shelter);
      const fuel = (fire?.fuel ?? 0) + Number(job.campChange === "feed");
      const lit = fire?.lit || job.campChange === "light";
      const remaining =
        (job.campChange === "pitch" ? tentMinutes.campfire : 0) +
        Math.max(
          0,
          this.fuelTonight - fuel - (game.storageStock?.firewood ?? 0),
          Number(!fuel && !lit),
        ) +
        Number(!lit);
      if (left <= remaining)
        return `This leaves ${left} min before dusk. ${remaining ? `Allow at least ${remaining} min to get tonight's fire ready. ` : ""}Keep 1 min to choose Rest until tomorrow.`;
      return;
    }
    const reserve = this.shelterReserve(job, roadBack);
    // Walking toward shelter uses the time reserved for the return trip.
    if (left > reserve.minutes || (reserve.walkingHome && left > 0)) return;
    return Number.isFinite(reserve.minutes)
      ? `This leaves ${left} min before dusk. ${reserve.reason} Keep 1 min to choose Rest until tomorrow.`
      : reserve.reason;
  }

  /** Minutes of stationary work that leave enough daylight to get ready for tonight. */
  get workDaylight() {
    return workBeforeRest(this.market.game.daylight, this.shelterReserve({}).minutes);
  }

  returnShelter(from: Point, available: (shelter: Shelter) => boolean = () => true) {
    const { game } = this.market;
    return (
      nearestShelter(
        game,
        from,
        (shelter) => available(shelter) && !this.orderNightStop(shelter),
      ) ??
      nearestShelter(game, from, (shelter) => available(shelter) && this.warmShelter(shelter)) ??
      nearestShelter(game, from, available)
    );
  }

  private shelterReserve(
    job: Pick<Job, "kind" | "destination" | "paceAfter" | "campChange">,
    roadBack = 0,
  ) {
    const game = this.market.game;
    const end = job.destination ?? game.position;
    const available = (shelter: Shelter) => job.campChange !== "pack" || !isTent(shelter);
    const place = this.returnShelter(end, available);
    if (!place) {
      const pace = job.paceAfter ?? game.pace;
      const openTiles = plotTiles.filter((p) => land(p) && !pitchBlocked(game, p));
      const steps =
        job.campChange === "pack" ? 0 : Math.min(...openTiles.map((p) => distance(end, p)));
      if (!Number.isFinite(steps))
        return {
          minutes: Infinity,
          reason: "There is no open ground for the tent. Make space for shelter before dusk.",
        };
      const travel = steps * pace + roadBack;
      return {
        minutes: travel + tentMinutes.pitch + tentMinutes.campfire + 2,
        reason: `Allow ${travel ? `${travel} min to reach open ground and ` : ""}${tentMinutes.pitch} min to pitch the tent, then at least ${tentMinutes.campfire + 2} min to build, fuel and light a campfire.`,
      };
    }
    const steps = manualReturnSteps(end, place);
    const walk = steps * (job.paceAfter ?? game.pace) + roadBack;
    const cold = !this.warmShelter(place.shelter);
    const trip =
      isTent(place.shelter) || !steps
        ? `The trip to shelter at ${coordinate(place.tile)} takes ${walk} min.`
        : `Allow up to ${walk} min to reach the cabin, depending on which tile you choose.`;
    return {
      minutes: walk + (cold ? eveningMinutes : 0),
      walkingHome:
        job.kind === "walk" &&
        (steps === 0 ||
          distance(game.position, end) + steps <= manualReturnSteps(game.position, place)) &&
        !roadBack,
      reason: `${trip}${cold ? " Allow an hour to prepare for a cold night." : ""}`,
    };
  }

  warmShelter(shelter: Shelter | undefined) {
    const fire = fireOf(shelter);
    const available = (fire?.fuel ?? 0) + (this.market.game.storageStock?.firewood ?? 0);
    return watchWarmth(shelter, this.season, !!fire?.lit && available >= this.fuelTonight) >= 0;
  }

  overnightRations(shelter: Shelter | undefined) {
    const { game, inTown } = this.market;
    return this.season === "Autumn"
      ? {
          meals: autumnMeals(game, shelter, inTown && !shelter),
          drinks: autumnDrinks(game, shelter, inTown && !shelter),
        }
      : pantryReserves(game);
  }

  /** Time to fix known shortages after the work order has allowed for the walk back to camp. */
  orderPreparationMinutes(shelter: Shelter | undefined, camp: Point, pace: number) {
    if (this.season !== "Autumn") return eveningMinutes;
    const { meals, drinks } = this.overnightRations(shelter);
    if (meals && drinks) return eveningMinutes;

    let chores = this.warmShelter(shelter) ? 0 : eveningMinutes;
    const game = this.market.game;
    let waterPace = pace;
    if (!meals) {
      // The camp tile is occupied even if the settler still needs to pitch the tent there.
      const ground = plotTiles.filter(
        (tile) => distance(camp, tile) > 0 && canForageAt(game, tile),
      );
      const steps = Math.min(...ground.map((tile) => distance(camp, tile)));
      const unload = pace > minutes.emptyStep ? minutes.transfer : 0;
      chores +=
        unload +
        steps * (minutes.emptyStep + minutes.loadedStep) +
        forageMinutes +
        minutes.transfer;
      waterPace = minutes.loadedStep;
    }
    if (!drinks) {
      const sources = plotTiles.filter((tile) => drinkingWaterSource(game, tile));
      const steps = Math.min(...sources.map((tile) => distance(camp, tile)));
      chores +=
        (waterPace > minutes.emptyStep ? minutes.transfer : 0) +
        fillPailMinutes +
        steps * (minutes.emptyStep + minutes.loadedStep);
    }
    // Keep the last minute so the player can choose Rest back at shelter.
    return Math.max(eveningMinutes, chores + 1);
  }

  /** Check the intended sleeping place before an order or week's rest spends the night. */
  orderNightStop(shelter: Shelter | undefined): string | undefined {
    const { meals, drinks } = this.overnightRations(shelter);
    if (this.season === "Autumn") {
      const chores = [];
      if (!shelter) chores.push("return to shelter or pitch the tent");
      if (isTent(shelter) && !shelter.campfire) chores.push("build a campfire");
      if (!this.warmShelter(shelter)) chores.push("load firewood and light the fire");
      if (!meals) chores.push("forage for a meal and bring it to camp");
      if (!drinks) chores.push("fill the drinking pail at the stream or well");
      return chores.length ? `Before resting, ${chores.join(", then ")}.` : undefined;
    }
    if (!meals || !drinks) {
      const missing = [!meals && "meal", !drinks && "drink"].filter(Boolean).join(" or ");
      return `Hunger and thirst · No ${missing} stored for tonight. Store food and water in a finished pantry, then choose Resume work or rest.`;
    }
    if (!this.warmShelter(shelter))
      return `Cold night ahead · Tonight needs a finished cabin, a lit hearth and ${this.fuelTonight} firewood in the hearth or storage area. Prepare it, then choose Resume work or rest.`;
    return undefined;
  }

  /** Today's weather, which the settler should prepare for before dark. */
  weatherNews(): string | undefined {
    const weather = this.weatherTonight;
    if (weather === "Rain") return "Rain tonight · Cover your firewood.";
    if (weather === "Cold spell")
      return `Cold spell tonight · The hearth needs ${this.fuelTonight} firewood tonight.`;
    return undefined;
  }

  /** Weather that stops a work order at dawn, so the settler can prepare for it. */
  orderDawnStop(): string | undefined {
    const weather = this.weatherTonight;
    if (weather === "Rain")
      return "Rain tonight · The work order waits at dawn. Cover your firewood, then choose Resume work.";
    if (weather === "Cold spell")
      return `Cold spell tonight · The work order waits at dawn. The hearth needs ${this.fuelTonight} firewood tonight. Choose Resume work when ready.`;
    return undefined;
  }

  rest() {
    const { game, spring } = this.market;
    if (this.ended) return;
    const shelter = this.shelter;
    const shelterFire = fireOf(shelter);
    // The occupied shelter gets first claim on shared fuel. Unattended fires still burn.
    const heated = burnFires(nightFires(game, shelter), this.fuelTonight, game.storageStock);
    const warm = watchWarmth(shelter, this.season, !!shelterFire && heated.has(shelterFire)) >= 0;
    this.autumnSleep = undefined;
    this.autumnHungry = false;
    this.autumnThirsty = false;
    if (spring.day >= winterDay) {
      this.retreat = takeNightlyRations(game, this.rations);
      if (!warm && this.unheated && !this.retreat) this.retreat = "cold";
      this.unheated = !warm;
    } else {
      this.autumnHungry = !takeAutumnMeal(game, shelter, this.market.inTown);
      this.autumnThirsty = !takeAutumnDrink(game, shelter, this.market.inTown);
      if (!shelter) this.autumnSleep = "exposed";
      else if (warm) this.autumnSleep = "rested";
      else this.autumnSleep = isTent(shelter) ? "coldTent" : "coldCabin";
    }
    if (this.retreat) {
      game.daylight = 0;
      game.planning = false;
      return;
    }
    const rain = this.weatherTonight === "Rain";
    if (rain) soakExposedFirewood(game);
    // Gardens stop growing once winter sets in.
    if (this.season !== "Winter") growGardens(game.plots, spring.growing, rain);
    this.market.trapChecked = false;
    spring.rest();
    game.planning = false;
    game.daylight = spring.ended ? 0 : daylightOn(winterAlmanac, spring.day);
    if (this.autumnLate) game.daylight -= 60;
  }

  /** The last day a week's rest from today would reach. */
  get weekEnd() {
    return Math.min(this.market.spring.day + restWeekNights, finalDay + 1);
  }

  /**
   * Rest through up to a week of nights. The rest stops before any night that would miss a
   * ration or leave the settler cold, and at dawn on a day that needs the settler: rain or a
   * cold spell, a new season, or a garden bed that is ready or has dried out. Returns what
   * stopped it, for the status message.
   */
  restWeek(): string {
    const { game, spring } = this.market;
    for (let night = 0; night < restWeekNights && !this.ended; night++) {
      const warning = this.orderNightStop(this.shelter);
      if (warning) return night ? warning : `Not resting · ${warning}`;
      const season = this.season;
      const beds = this.beds().map(({ tile, crop }) => ({ tile, ...crop }));
      this.rest();
      if (this.ended) break;
      if (this.season !== season)
        return `Winter · ${shortDate(spring.day)}. From tonight each night needs a stored meal and drink, a lit cabin hearth and enough firewood in the hearth or storage area.`;
      const news = this.weatherNews();
      if (news) return news;
      for (const before of beds) {
        const crop = game.plot(before.tile).site;
        if (crop?.kind !== "Garden" || !crop.crop) continue;
        const name = `${crop.crop.variety} bed at ${coordinate(before.tile)}`;
        if (cropReady(crop.crop, spring.growing) && !cropReady(before, spring.growing))
          return `The ${name} is ready to harvest.`;
        if (before.moist && !crop.crop.moist && !cropReady(crop.crop, spring.growing))
          return `The ${name} has dried out. Water it to keep it growing.`;
      }
    }
    return this.ended ? "" : `Rested until ${shortDate(spring.day)}.`;
  }

  /** The garden beds with crops in them. */
  private beds() {
    return this.market.game.plots.flatMap(({ site }, i) =>
      site?.kind === "Garden" && site.crop ? [{ tile: plotTiles[i], crop: site.crop }] : [],
    );
  }

  save(haul?: WorkOrder) {
    localStorage.setItem(
      campaignKey,
      JSON.stringify({
        version: 2,
        market: this.market.record(haul),
        rations: this.rations,
        retreat: this.retreat,
        unheated: this.unheated,
        autumnSleep: this.autumnSleep,
        autumnHungry: this.autumnHungry,
        autumnThirsty: this.autumnThirsty,
      }),
    );
  }

  static resume(encoded: string) {
    const data = JSON.parse(encoded);
    if (data.version === 1) {
      if (data.calendar === undefined) fromTenDayCalendar(data.market);
      else if (data.calendar !== septemberMark) throw Error("Unknown campaign calendar");
      fromSeptemberCalendar(data.market);
    } else if (data.version !== 2) throw Error("Unknown campaign save");
    const { market, haul } = Market.restore(data.market, finalDay, winterAlmanac, autumnGrowing);
    const campaign = new Campaign(market);
    if (data.drinkingPail !== undefined) {
      if (
        !Number.isInteger(data.drinkingPail) ||
        data.drinkingPail < 0 ||
        data.drinkingPail > pailDrinks
      )
        throw Error("Invalid drinking pail");
      // Older campaigns let a full pail travel alongside an unrelated load.
      const game = market.game;
      if (quantity(game.load)) game.plot(game.position).stock.water += data.drinkingPail;
      else game.load.water = data.drinkingPail;
    }
    if (data.autumnThirsty !== undefined && typeof data.autumnThirsty !== "boolean")
      throw Error("Invalid autumn drink history");
    campaign.autumnThirsty = data.autumnThirsty ?? false;
    if (data.autumnSleep !== undefined) {
      if (
        typeof data.autumnSleep !== "string" ||
        !Object.hasOwn(autumnSleepNotes, data.autumnSleep)
      )
        throw Error("Invalid autumn sleep history");
      campaign.autumnSleep = data.autumnSleep;
    }
    if (data.autumnHungry !== undefined && typeof data.autumnHungry !== "boolean")
      throw Error("Invalid autumn meal history");
    campaign.autumnHungry = data.autumnHungry ?? false;
    if (data.rations !== undefined) {
      if (typeof data.rations?.hungry !== "boolean" || typeof data.rations?.thirsty !== "boolean")
        throw Error("Invalid ration history");
      campaign.rations.hungry = data.rations.hungry;
      campaign.rations.thirsty = data.rations.thirsty;
    }
    if (data.unheated !== undefined && typeof data.unheated !== "boolean")
      throw Error("Invalid warmth history");
    campaign.unheated = data.unheated ?? false;
    if (data.retreat !== undefined && !["hunger", "thirst", "cold"].includes(data.retreat))
      throw Error("Invalid retreat");
    campaign.retreat = data.retreat;
    market.game.message = "First winter resumed.";
    return { campaign, haul };
  }
}

/** The date of a day counted from 1 on 1 September, as version 1 saves count. */
const septemberDate = (day: number) =>
  dateAfter(septemberStart, Math.min(day, septemberFinalDay) - 1);

/** The September-count day an older ten-day campaign day becomes. See `fromTenDayCalendar`. */
function fromTenDayDay(day: number) {
  return day < 7 ? 15 * day - 14 : day - 7 + (septemberFinalDay - 3);
}

/** The parts of an older campaign save's market record that the calendar mappings rewrite. */
interface OldMarket {
  homestead: {
    spring: { day: number };
    daylight: number;
    clock?: string;
    plots: { site?: { kind: string; crop?: Crop } | null }[];
  };
  foodStock?: number;
  seedStock: number;
  squashStock?: number;
}

/**
 * Map a market record saved on the ten-day calendar onto the version 1 calendar that began on
 * 1 September, in place; `fromSeptemberCalendar` then brings it to the current one. The six days
 * before winter spread over the autumn a fortnight apart, from 1 September to 15 November, so
 * the old rain day lands on the new one. The winter days keep the nights left before the thaw:
 * the old first winter night becomes 18 December and the old cold spell 19 December. Daylight
 * keeps its share of the day. Growing crops keep their share of the growth they need, and the
 * merchant's food and seed stock gain what the new rules add. Values that do not fit are left
 * alone for the restore to refuse.
 */
function fromTenDayCalendar(market: OldMarket) {
  const home = market.homestead;
  const old = home.spring?.day;
  if (!Number.isInteger(old) || old < 1 || old > tenDayWinterAlmanac.dates.length + 1) return;
  const day = fromTenDayDay(old);
  if (typeof home.daylight === "number") {
    const length = home.clock
      ? daylightOn(tenDayWinterAlmanac, old)
      : tenDayWinterAlmanac.legacyMinutes(old);
    if (home.daylight <= length) {
      home.daylight = Math.round((home.daylight * dayLength(septemberDate(day))) / length);
      home.clock = "sunset";
    }
  }
  home.spring.day = day;
  for (const plot of home.plots ?? []) {
    const crop = plot?.site?.kind === "Garden" ? plot.site.crop : undefined;
    if (!crop || !Object.hasOwn(crops, crop.variety)) continue;
    const share = crop.days / crops[crop.variety].days;
    crop.days = Math.round(share * septemberCropDays[crop.variety]);
    crop.moist = crop.watered ? autumnGrowing.moistDays : 0;
  }
  if (Number.isSafeInteger(market.foodStock))
    market.foodStock = (market.foodStock ?? 0) + marketRules.foodStock - 8;
  if (Number.isSafeInteger(market.seedStock))
    market.seedStock += marketRules.autumnSeedStock - marketRules.seedStock;
  market.squashStock = 0;
}

/**
 * Map a market record saved on the version 1 calendar, which began on 1 September, onto the
 * current one that begins on 11 October, in place. A day keeps its date, 40 days earlier in the
 * count, and keeps its daylight. A day before 11 October resumes on day 1 with its share of the
 * day. Growing crops keep their share of the growth they need on the current crop times. Values
 * that do not fit are left alone for the restore to refuse.
 */
function fromSeptemberCalendar(market: OldMarket) {
  const home = market.homestead;
  const old = home.spring?.day;
  if (!Number.isInteger(old) || old < 1 || old > septemberFinalDay + 1) return;
  const day = Math.max(1, old + firstWinterDay(septemberStart) - 1);
  if (typeof home.daylight === "number") {
    // Version 1 days ran from sunrise to sunset, with or without the clock mark.
    const length = dayLength(septemberDate(old));
    if (home.daylight <= length) {
      home.daylight = Math.round((home.daylight * daylightOn(winterAlmanac, day)) / length);
      home.clock = "sunset";
    }
  }
  home.spring.day = day;
  for (const plot of home.plots ?? []) {
    const crop = plot?.site?.kind === "Garden" ? plot.site.crop : undefined;
    if (!crop || !Object.hasOwn(crops, crop.variety) || !Number.isFinite(crop.days)) continue;
    const share = crop.days / septemberCropDays[crop.variety];
    crop.days = Math.round(share * autumnGrowing.crops[crop.variety].days);
  }
}
