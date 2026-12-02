import type { WorkOrder } from "./haul";
import { Cabin, cabinStageCount, recipe } from "./cabin";
import { type Almanac, marketAlmanac } from "./calendar";
import { type Growing, sowingMinutes } from "./garden";
import { Spring } from "./spring";
import { restoreSpring, snapshot } from "./spring-save";
import { Homestead, loadedStepFor, distance, room, startSite, type Job } from "./world";

export const marketKey = "the-cabin.market-day";
export const saleOffers = [
  { material: "food", price: 2 },
  { material: "fur", price: 3 },
] as const;
type SaleOffer = (typeof saleOffers)[number];
export const marketRules = {
  reserve: 3,
  seedPrice: 3,
  /** Turnip seed for Market day, and for First winter's autumn beds. */
  seedStock: 2,
  autumnSeedStock: 4,
  foodPrice: 2,
  /** First winter's food: enough for its 21 winter nights, with a little to spare. */
  foodStock: 24,
  roadMinutes: 30,
  order: { firewood: 2, payment: 3 },
};
/**
 * Market day opens in the afternoon with six hours of daylight left, so the town round trip
 * (30 minutes empty, 60 loaded each way) still weighs on the day. Six hours is about the least
 * that fits the empty-purse route: felling, bucking and splitting one tree take 230 minutes,
 * and its shortest round leaves a quarter of an hour to spare.
 */
export const marketDaylight = 360;
export const trapline = { x: 8, y: 6 };
export const road = { x: 15, y: 5 };
export const pantry = { x: 5, y: 5 };

export class Market {
  coins = 1;
  seedStock = marketRules.seedStock;
  squashStock = 1;
  foodStock?: number;
  /**
   * Whether the trapline was checked today, in a scenario of many days. A trapline holds one
   * fur a day. Undefined on Market day, whose single day has no such limit.
   */
  trapChecked?: boolean;
  purchased = { food: 0, fur: 0 };
  inTown = false;
  order: "offered" | "accepted" | "paid" = "offered";
  constructor(
    readonly game: Homestead,
    readonly spring: Spring,
  ) {}

  static start(penniless: boolean) {
    const game = new Homestead();
    const spring = new Spring();
    spring.seeds = { turnip: 0, squash: 0 };
    game.daylight = marketDaylight;
    const cabin = new Cabin({ ...startSite });
    cabin.delivered = { ...recipe };
    cabin.stage = cabinStageCount;
    game.cabins.push(cabin);
    game.plot(pantry).site = { kind: "Pantry", complete: true, delivered: 2, stored: 4 };
    game.plot(game.position).site = { kind: "Garden" };
    game.plot({ x: 7, y: 5 }).site = { kind: "Well", complete: true, delivered: 4 };
    const market = new Market(game, spring);
    if (penniless) market.coins = 0;
    return market;
  }

  get sowingOpen() {
    return this.game.daylight > sowingMinutes;
  }

  get roadMinutes() {
    return marketRules.roadMinutes * this.game.pace;
  }

  travel() {
    if (this.game.daylight < this.roadMinutes) return;
    this.game.daylight -= this.roadMinutes;
    this.inTown = !this.inTown;
    this.game.message = this.inTown ? "Arrived at the river town." : "Back on the homestead road.";
  }

  jobs(): Job[] {
    const { game } = this;
    const jobs: Job[] = [];
    if (!distance(game.position, trapline))
      jobs.push({
        label: "Collect 1 fur from the trapline",
        paceAfter: loadedStepFor("fur"),
        minutes: 15,
        enabled: room(game.load, "fur") > 0 && !this.trapChecked,
        reason: this.trapChecked ? "Trapline checked today" : "Pack full",
        run: () => {
          game.load.fur++;
          if (this.trapChecked !== undefined) this.trapChecked = true;
        },
      });
    const site = game.plot(game.position).site;
    if (site?.kind === "Pantry" && site.complete)
      jobs.push({
        label: "Withdraw 1 portion",
        paceAfter: loadedStepFor("food"),
        minutes: 1,
        enabled: site.stored > 0 && room(game.load, "food") > 0,
        reason: site.stored > 0 ? "Pack full" : "Pantry empty",
        run: () => {
          site.stored--;
          game.load.food++;
        },
      });
    return jobs;
  }

  sell({ material, price }: SaleOffer) {
    if (this.game.load[material] < 1) return;
    this.game.load[material]--;
    this.purchased[material]++;
    this.coins += price;
  }

  get outcome() {
    const site = this.game.plot(pantry).site;
    const stored = site?.kind === "Pantry" ? site.stored : 0;
    const sown = this.game.plots.some(({ site }) => site?.kind === "Garden" && site.crop);
    const reasons: string[] = [];
    if (!sown) reasons.push("The garden was still unsown at sundown.");
    if (stored < marketRules.reserve)
      reasons.push(
        `The pantry held only ${stored} of the required ${marketRules.reserve} portions.`,
      );
    return reasons;
  }

  deliverFirewood() {
    const { firewood, payment } = marketRules.order;
    if (this.order !== "accepted" || this.game.load.firewood < firewood) return;
    this.game.load.firewood -= firewood;
    this.coins += payment;
    this.order = "paid";
  }

  buyFood() {
    if (!this.foodStock) return "The merchant has sold the last food portion.";
    if (!room(this.game.load, "food")) return "Your pack is full.";
    if (this.coins < marketRules.foodPrice)
      return `Need ${marketRules.foodPrice} coins for one food portion.`;
    this.coins -= marketRules.foodPrice;
    this.foodStock--;
    this.game.load.food++;
    return "Bought one food portion.";
  }

  buySeed(variety: "turnip" | "squash" = "turnip") {
    const stock = variety === "turnip" ? "seedStock" : "squashStock";
    if (!this[stock]) return "The merchant has sold the last seed.";
    if (this.coins < marketRules.seedPrice)
      return `Need ${marketRules.seedPrice} coins for one seed.`;
    this.coins -= marketRules.seedPrice;
    this[stock]--;
    this.spring.seeds[variety]++;
    return `Bought one ${variety} seed.`;
  }

  record(haul?: WorkOrder) {
    const { coins, purchased, order, seedStock, inTown } = this;
    return {
      version: 1,
      coins,
      purchased,
      order,
      seedStock,
      foodStock: this.foodStock,
      squashStock: this.squashStock,
      trapChecked: this.trapChecked,
      inTown,
      homestead: snapshot(this.game, this.spring, haul),
    };
  }

  save() {
    localStorage.setItem(marketKey, JSON.stringify(this.record()));
  }

  static resume(encoded: string) {
    const { market } = Market.restore(JSON.parse(encoded));
    // A save from the older sunrise start resumes no earlier than the afternoon start.
    market.game.daylight = Math.min(market.game.daylight, marketDaylight);
    market.game.message = "Market day resumed.";
    return market;
  }

  static restore(
    data: ReturnType<Market["record"]> & { foodBought?: number },
    lastDay?: number,
    almanac: Almanac = marketAlmanac,
    growing?: Growing,
  ) {
    if (
      data.version !== 1 ||
      typeof data.inTown !== "boolean" ||
      !Number.isSafeInteger(data.coins) ||
      data.coins < 0 ||
      !Number.isSafeInteger(data.seedStock) ||
      data.seedStock < 0 ||
      data.seedStock > Math.max(marketRules.seedStock, marketRules.autumnSeedStock) ||
      (data.trapChecked !== undefined && typeof data.trapChecked !== "boolean")
    )
      throw Error("Invalid market save");
    const { game, spring, haul } = restoreSpring(data.homestead, lastDay, almanac, growing);
    const market = new Market(game, spring);
    market.coins = data.coins;
    market.seedStock = data.seedStock;
    market.trapChecked = data.trapChecked;
    market.squashStock = data.squashStock ?? 1;
    if (market.squashStock !== 0 && market.squashStock !== 1) throw Error("Invalid squash stock");
    if (data.foodStock !== undefined) {
      if (
        !Number.isSafeInteger(data.foodStock) ||
        data.foodStock < 0 ||
        data.foodStock > marketRules.foodStock
      )
        throw Error("Invalid merchant food stock");
      market.foodStock = data.foodStock;
    }
    for (const { material } of saleOffers) {
      const bought = data.purchased?.[material] ?? (material === "food" ? data.foodBought : 0) ?? 0;
      if (!Number.isSafeInteger(bought) || bought < 0) throw Error("Invalid merchant stock");
      market.purchased[material] = bought;
    }
    const order = data.order ?? "offered";
    if (order !== "offered" && order !== "accepted" && order !== "paid")
      throw Error("Invalid order");
    market.order = order;
    market.inTown = data.inTown;
    return { market, haul };
  }
}
