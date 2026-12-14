import { autumnRainDay, finalDay, fuelOn, winterDay, type Campaign } from "./campaign";
import { firewoodExposed, nightFuelStores } from "./firewood";
import { burnFires, fireOf, isTent, nightFires, type Shelter, staysWarm } from "./night";
import { coordinate, distance, type Homestead } from "./world";

/** Project the same burns and outdoor storage loss as rest, without spending the player's fuel. */
export function heatedNights(game: Homestead, shelter: Shelter, day: number, end: number) {
  const fires = nightFires(game, shelter).map((fire) => fire && { lit: fire.lit, fuel: fire.fuel });
  const occupied = fires[0];
  if (!occupied?.lit) return 0;
  const stores = nightFuelStores(game).map(({ firewood }) => ({ firewood }));
  // The storage area comes first among the stores. Covered woodpiles stay dry.
  const exposed = game.storage && firewoodExposed(game, game.storage) ? stores[0] : undefined;
  for (let night = day; night < end; night++) {
    if (!burnFires(fires, fuelOn(night), stores).has(occupied)) return night - day;
    if (night === autumnRainDay && exposed?.firewood) exposed.firewood--;
  }
  return end - day;
}

const nightsLabel = (count: number) => `${count} ${count === 1 ? "night" : "nights"}`;

/** Show the current sleeping place, or the camp a work order would return to from here. */
export function campReadiness(campaign: Campaign) {
  const { game, spring } = campaign.market;
  const place = campaign.shelter ? undefined : campaign.returnShelter(game.position);
  const shelter = campaign.shelter ?? place?.shelter;
  let location = "";
  if (place) {
    const name = `the ${isTent(shelter) ? "tent" : "cabin"} at ${coordinate(place.tile)}`;
    const road = campaign.market.inTown ? campaign.market.roadMinutes : 0;
    const travel = road + distance(game.position, place.tile) * game.pace;
    if (travel > game.daylight)
      return `Camp readiness · 0 prepared nights here tonight. Reaching ${name} takes ${travel} min. Only ${game.daylight} min of daylight remain.`;
    location = `${campaign.market.inTown ? "Walk home. " : ""}Return to ${name} before resting. `;
  }
  const { meals, drinks } = campaign.overnightRations(shelter);
  const supplies = `${meals} ${meals === 1 ? "meal" : "meals"} · ${drinks} ${drinks === 1 ? "drink" : "drinks"}`;
  if (!shelter)
    return `Camp readiness · 0 prepared nights · ${supplies}. ${campaign.season === "Winter" ? "Finish a cabin and light its hearth." : "Pitch the tent and build a campfire, or finish a cabin."}`;

  const end = campaign.season === "Autumn" ? winterDay : finalDay + 1;
  const fuel = heatedNights(game, shelter, spring.day, end);
  const warm = staysWarm(shelter, campaign.season, true);
  const nights = warm ? Math.min(meals, drinks, fuel) : 0;
  const limits = [
    meals === nights && "meals",
    drinks === nights && "drinks",
    fuel === nights && "fuel",
  ]
    .filter(Boolean)
    .join(" and ");
  let reason: string;
  if (!warm) reason = "Winter nights need a finished cabin with a lit hearth.";
  else if (nights === end - spring.day)
    reason =
      campaign.season === "Autumn"
        ? "Prepared until winter. From 1 December, use pantry rations and a lit cabin hearth."
        : "Prepared through the thaw.";
  else if (isTent(shelter) && !shelter.campfire)
    reason = "Build a campfire beside the tent, add firewood and light it.";
  else if (!fireOf(shelter)?.lit)
    reason = `Load firewood and light the ${isTent(shelter) ? "campfire" : "hearth"}.`;
  else
    reason = `${limits.charAt(0).toUpperCase() + limits.slice(1)} ${limits === "fuel" ? "runs" : "run"} out first.`;
  return `${location}Camp readiness · ${nights} prepared ${nights === 1 ? "night" : "nights"} · ${supplies} · fuel for ${nightsLabel(fuel)} this season. ${reason}`;
}
