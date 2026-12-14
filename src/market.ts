import type { Almanac } from "./calendar";
import type { Growing } from "./garden";
import type { WorkOrder } from "./haul";
import type { GrowingSeason } from "./growing-season";
import { restoreHomestead, snapshot } from "./homestead-save";
import { distance, type Homestead, type Job, loadedStepFor, room } from "./world";

export const saleOffers = [
  { material: "food", price: 2 },
  { material: "fur", price: 3 },
] as const;
type SaleOffer = (typeof saleOffers)[number];
export const marketRules = {
  seedPrice: 3,
  seedStock: 4,
  foodPrice: 2,
  /** First winter's food: enough for its 21 winter nights, with a little to spare. */
  foodStock: 24,
  roadMinutes: 30,
  order: { firewood: 2, payment: 3 },
};
export const trapline = { x: 8, y: 6 };
export const road = { x: 15, y: 5 };

export class Market {
  coins = 4;
  seedStock = marketRules.seedStock;
  squashStock = 0;
  foodStock = marketRules.foodStock;
  trapChecked = false;
  purchased = { food: 0, fur: 0 };
  inTown = false;
  order: "offered" | "accepted" | "paid" = "offered";
  constructor(
    readonly game: Homestead,
    readonly spring: GrowingSeason,
  ) {}

  get roadMinutes() {
    return marketRules.roadMinutes * this.game.pace;
  }

  travel() {
    if (this.game.daylight < this.roadMinutes) return;
    this.game.daylight -= this.roadMinutes;
    this.inTown = !this.inTown;
    this.game.message = this.inTown ? "Arrived at the river town." : "Back on the homestead road.";
    if (this.inTown)
      this.game.onLabour?.({
        kind: "market",
        tile: { ...this.game.position },
        minutes: this.roadMinutes,
        gains: [],
      });
  }

  jobs(): Job[] {
    const { game } = this;
    const jobs: Job[] = [];
    if (!distance(game.position, trapline))
      jobs.push({
        label: "Collect 1 fur from the trapline",
        kind: "trapline",
        paceAfter: loadedStepFor("fur"),
        minutes: 15,
        enabled: room(game.load, "fur") > 0 && !this.trapChecked,
        reason: this.trapChecked ? "Trapline checked today" : "Pack full",
        run: () => {
          game.load.fur++;
          this.trapChecked = true;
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

  static restore(
    data: ReturnType<Market["record"]>,
    lastDay: number,
    almanac: Almanac,
    growing: Growing,
  ) {
    if (
      data.version !== 1 ||
      typeof data.inTown !== "boolean" ||
      !Number.isSafeInteger(data.coins) ||
      data.coins < 0 ||
      !Number.isSafeInteger(data.seedStock) ||
      data.seedStock < 0 ||
      data.seedStock > marketRules.seedStock ||
      typeof data.trapChecked !== "boolean"
    )
      throw Error("Invalid market save");
    const { game, spring, haul } = restoreHomestead(data.homestead, lastDay, almanac, growing);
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
      const bought = data.purchased?.[material];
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
