import { ordinaryNightFuel, autumnRainDay, soakExposedFirewood } from "./firewood";
import { growGardens } from "./garden";
import type { WorkOrder } from "./haul";
import { Market, marketRules } from "./market";
import { fireOf, watchWarmth } from "./night";
import { takeNightlyRations } from "./rations";
import { daylightOn, winterAlmanac } from "./calendar";
import { Spring } from "./spring";
import { Homestead } from "./world";

export const campaignKey = "the-cabin.first-winter";
export const winterDay = 7;
export const finalDay = 10;

export class Campaign {
  constructor(readonly market: Market) {
    market.foodStock ??= marketRules.foodStock;
  }
  readonly rations = { hungry: false, thirsty: false };
  unheated = false;
  retreat: "hunger" | "thirst" | "cold" | undefined;

  get weatherTonight() {
    const day = this.market.spring.day;
    if (day === autumnRainDay) return "Rain";
    if (day === winterDay + 1) return "Cold spell";
    return undefined;
  }

  get fuelTonight() {
    return this.weatherTonight === "Cold spell" ? ordinaryNightFuel * 2 : ordinaryNightFuel;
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
    const market = new Market(new Homestead(), spring);
    market.game.daylight = daylightOn(winterAlmanac, spring.day);
    market.coins = 4;
    return new Campaign(market);
  }

  get season() {
    const day = this.market.spring.day;
    if (day > finalDay) return "Thaw";
    if (day >= winterDay) return "Winter";
    return day <= 3 ? "Spring" : day <= 5 ? "Summer" : "Autumn";
  }

  rest() {
    const { game, spring } = this.market;
    if (this.ended) return;
    if (spring.day >= winterDay) {
      this.retreat = takeNightlyRations(game, this.rations);
      const shelter = this.shelter;
      let heated = false;
      // Every lit fire burns tonight's fuel, wherever the settler sleeps.
      for (const fire of [...game.cabins.map((cabin) => cabin.hearth), game.tent.campfire]) {
        const burning = fire?.burn(this.fuelTonight) ?? false;
        if (fire && fire === fireOf(shelter)) heated = burning;
      }
      // A night that costs warmth is unheated: in winter the tent is, even beside a fire.
      const warm = !!shelter && watchWarmth(shelter, this.season, heated) >= 0;
      if (!warm && this.unheated && !this.retreat) this.retreat = "cold";
      this.unheated = !warm;
    }
    if (this.retreat) {
      game.daylight = 0;
      game.planning = false;
      return;
    }
    if (this.weatherTonight === "Rain") soakExposedFirewood(game);
    growGardens(game.plots);
    spring.rest();
    game.planning = false;
    game.daylight = spring.ended ? 0 : daylightOn(winterAlmanac, spring.day);
  }

  save(haul?: WorkOrder) {
    localStorage.setItem(
      campaignKey,
      JSON.stringify({
        version: 1,
        market: this.market.record(haul),
        rations: this.rations,
        retreat: this.retreat,
        unheated: this.unheated,
      }),
    );
  }

  static resume(encoded: string) {
    const data = JSON.parse(encoded);
    if (data.version !== 1) throw Error("Unknown campaign save");
    const { market, haul } = Market.restore(data.market, finalDay, winterAlmanac);
    const campaign = new Campaign(market);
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
