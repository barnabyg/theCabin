import type { Shelter } from "./night";
import type { Pantry } from "./outbuilding";
import { stepMinutes, type Homestead, type Job } from "./world";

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

export function forageForFood(game: Homestead): Job {
  return {
    label: "Forage for food · 4 portions",
    minutes: 60,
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
