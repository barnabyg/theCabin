import { autumnRainDay, finalDay, fuelOn, winterDay, type Campaign } from "./campaign";
import { firewoodExposed } from "./firewood";
import { nearestShelter } from "./haul";
import { burnFires, fireOf, isTent, nightFires, type Shelter, watchWarmth } from "./night";
import { coordinate, type Homestead } from "./world";

/** Project the same burns and outdoor storage loss as rest, without spending the player's fuel. */
function heatedNights(game: Homestead, shelter: Shelter, day: number, end: number) {
  const fires = nightFires(game, shelter).map((fire) => fire && { lit: fire.lit, fuel: fire.fuel });
  const occupied = fires[0];
  if (!occupied?.lit) return 0;
  const storage = { firewood: game.storageStock?.firewood ?? 0 };
  const storageTile = game.storage;
  const exposed = storageTile && firewoodExposed(game, storageTile);
  for (let night = day; night < end; night++) {
    if (!burnFires(fires, fuelOn(night), storage).has(occupied)) return night - day;
    if (night === autumnRainDay && exposed && storage.firewood) storage.firewood--;
  }
  return end - day;
}

const nightsLabel = (count: number) => `${count} ${count === 1 ? "night" : "nights"}`;

/** Show the current sleeping place, or the camp a work order would return to from here. */
export function campReadiness(campaign: Campaign) {
  const { game, spring } = campaign.market;
  const place = campaign.shelter
    ? undefined
    : (nearestShelter(game, game.position, (shelter) => !campaign.orderNightStop(shelter)) ??
      nearestShelter(game, game.position));
  const shelter = campaign.shelter ?? place?.shelter;
  const location = place
    ? `${campaign.market.inTown ? "Walk home. " : ""}Return to the ${isTent(shelter) ? "tent" : "cabin"} at ${coordinate(place.tile)} before resting. `
    : "";
  const { meals, drinks } = campaign.overnightRations(shelter);
  const supplies = `${meals} ${meals === 1 ? "meal" : "meals"} · ${drinks} ${drinks === 1 ? "drink" : "drinks"}`;
  if (!shelter)
    return `Camp readiness · 0 prepared nights · ${supplies}. ${campaign.season === "Winter" ? "Finish a cabin and light its hearth." : "Pitch the tent and build a campfire, or finish a cabin."}`;

  const end = campaign.season === "Autumn" ? winterDay : finalDay + 1;
  const fuel = heatedNights(game, shelter, spring.day, end);
  const warm = watchWarmth(shelter, campaign.season, true) >= 0;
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
