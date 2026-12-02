import { fixedObstruction } from "./cabin";
import { road, trapline } from "./market";
import type { Shelter } from "./night";
import type { Pantry } from "./outbuilding";
import {
  distance,
  room,
  pailDrinks,
  loadedStepFor,
  stepMinutes,
  streamBank,
  type Homestead,
  type Job,
  type Point,
} from "./world";

export { pailDrinks } from "./world";
export const fillPailMinutes = 2;
export const forageMinutes = 60;

export function drinkingWaterSource(game: Homestead, tile: Point) {
  const site = game.plot(tile).site;
  return streamBank(tile) || (site?.kind === "Well" && site.complete);
}

export function drinkingPailJobs(game: Homestead): Job[] {
  if (!drinkingWaterSource(game, game.position)) return [];
  return [
    {
      label: `Fill drinking pail · ${pailDrinks} drinks`,
      minutes: fillPailMinutes,
      rightClick: "when-standing-here",
      paceAfter: loadedStepFor("water"),
      enabled: room(game.load, "water") > 0,
      reason: game.load.water === pailDrinks ? "Pail full" : "Set down your load",
      run: () => {
        game.load.water = pailDrinks;
      },
    },
  ];
}

export function autumnDrinks(game: Homestead, shelter: Shelter | undefined, inTown = false) {
  return autumnStocks(game, shelter, inTown).reduce((sum, stock) => sum + stock.water, 0);
}

export function takeAutumnDrink(game: Homestead, shelter: Shelter | undefined, inTown = false) {
  const stock = autumnStocks(game, shelter, inTown).find((source) => source.water > 0);
  if (stock) stock.water--;
  else return false;
  return true;
}

export interface MissedRations {
  hungry: boolean;
  thirsty: boolean;
}

/** Use the stores where the settler sleeps before eating into the travelling pack. */
export function autumnStocks(game: Homestead, shelter: Shelter | undefined, inTown = false) {
  if (inTown) return [game.load];
  const ground = shelter ? game.fireStacks(shelter) : [game.plot(game.position).stock];
  return [...ground, game.load];
}

export function autumnMeals(game: Homestead, shelter: Shelter | undefined, inTown = false) {
  return autumnStocks(game, shelter, inTown).reduce((total, stock) => total + stock.food, 0);
}

export function takeAutumnMeal(game: Homestead, shelter: Shelter | undefined, inTown = false) {
  const source = autumnStocks(game, shelter, inTown).find((stock) => stock.food > 0);
  if (!source) return false;
  source.food--;
  return true;
}

export function canForageAt(game: Homestead, tile: Point) {
  return !fixedObstruction(game, tile) && distance(tile, road) > 0 && distance(tile, trapline) > 0;
}

export function forageForFood(game: Homestead): Job | undefined {
  if (!canForageAt(game, game.position)) return;
  return {
    label: "Forage for food · 4 portions",
    minutes: forageMinutes,
    run: () => {
      game.plot(game.position).stock.food += 4;
    },
  };
}

function pantries(game: Homestead): Pantry[] {
  return game.plots.flatMap(({ site }) => (site?.kind === "Pantry" && site.complete ? [site] : []));
}

export function pantryReserves(game: Homestead) {
  let meals = 0;
  let drinks = 0;
  for (const pantry of pantries(game)) {
    meals += pantry.stored;
    drinks += pantry.water ?? 0;
  }
  return { meals, drinks };
}

export function storeDrinkingWater(game: Homestead): Job[] {
  const pantry = game.plot(game.position).site;
  if (pantry?.kind !== "Pantry" || !pantry.complete) return [];
  return [
    {
      label: "Store drinking water",
      paceAfter: stepMinutes({ ...game.load, water: 0 }),
      minutes: 1,
      enabled: game.load.water > 0,
      reason: "No water carried",
      run: () => {
        pantry.water = (pantry.water ?? 0) + game.load.water;
        game.load.water = 0;
      },
    },
  ];
}

export function takeNightlyRations(game: Homestead, missed: MissedRations) {
  const stores = pantries(game);
  const meal = stores.find((pantry) => pantry.stored > 0);
  const drink = stores.find((pantry) => (pantry.water ?? 0) > 0);
  if (meal) meal.stored--;
  if (drink) drink.water = (drink.water ?? 0) - 1;
  const cause = !meal && missed.hungry ? "hunger" : !drink && missed.thirsty ? "thirst" : undefined;
  missed.hungry = !meal;
  missed.thirsty = !drink;
  return cause;
}
