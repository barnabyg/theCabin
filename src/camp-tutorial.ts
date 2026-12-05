import type { Campaign } from "./campaign";
import { clearing, plotTiles } from "./map-grid";
import { drinkingWaterSource } from "./rations";
import { element } from "./ui";
import { plantingPlan, winterLesson } from "./winter-tutorial";
import { coordinate, distance, type Homestead } from "./world";

function fuelHint(game: Homestead, camp: string) {
  if (game.load.logs || game.plot(game.tent.pitched ?? game.position).stock.logs)
    return `At the tent on ${camp}, choose Split 1 log. Splitting there leaves firewood within reach of the campfire.`;
  const sources = plotTiles.filter((p) => {
    const plot = game.plot(p);
    return plot.stock.logs || plot.timber === "Tree" || plot.timber === "Felled";
  });
  // Prefer work already done, then the shortest walk from the settler.
  const rank = (p: (typeof plotTiles)[number]) => {
    const plot = game.plot(p);
    return plot.stock.logs ? 0 : plot.timber === "Felled" ? 1 : 2;
  };
  const source = sources.sort(
    (a, b) => rank(a) - rank(b) || distance(game.position, a) - distance(game.position, b),
  )[0];
  if (!source) return `Carry split firewood to the tent on ${camp}.`;
  const plot = game.plot(source);
  const job = plot.stock.logs
    ? "Pick up logs and drag one back to camp"
    : plot.timber === "Felled"
      ? "Limb and buck the felled tree to make logs"
      : "Fell tree to bring the trunk down";
  const dx = source.x - game.position.x;
  const dy = source.y - game.position.y;
  if (!dx && !dy) return `${job}.`;
  const directions = [
    dy && `${dy < 0 ? "↑" : "↓"} ${Math.abs(dy)}`,
    dx && `${dx < 0 ? "←" : "→"} ${Math.abs(dx)}`,
  ].filter(Boolean);
  const area = clearing(source) ? "in the clearing" : "outside the clearing";
  return `Right-click ${coordinate(source)} (${area}), or use the arrow keys from here (${directions.join(", ")}). ${job}.`;
}

function campLesson(campaign: Campaign) {
  const { game } = campaign.market;
  const { tent } = game;
  if (!tent.pitched)
    return ["1 of 5 · Pitch your tent", "On open ground, choose Pitch tent in Field Notes."];
  const camp = coordinate(tent.pitched);
  const fire = tent.campfire;
  if (!fire) return ["2 of 5 · Build a campfire", `At the tent on ${camp}, choose Build campfire.`];
  if (!fire.fuel && !game.plot(tent.pitched).stock.firewood && !game.load.firewood)
    return ["3 of 5 · Gather firewood", fuelHint(game, camp)];
  if (!fire.lit || !fire.fuel)
    return [
      "4 of 5 · Light the campfire",
      `At the tent on ${camp}, ${fire.fuel ? "choose Light campfire" : "choose Add firewood, then Light campfire"}. One piece lasts an autumn night.`,
    ];
  const { drinks, meals } = campaign.overnightRations(tent);
  if (!drinks) {
    const source = plotTiles
      .filter((tile) => drinkingWaterSource(game, tile))
      .sort((a, b) => distance(game.position, a) - distance(game.position, b))[0];
    return [
      "5 of 5 · Fetch drinking water",
      `Free your hands and go to ${source ? coordinate(source) : "a stream bank"}. Choose Fill drinking pail. Carry it back to ${camp} and set it down at the tent for tonight.`,
    ];
  }
  if (!meals)
    return [
      "5 of 5 · Gather food",
      `Choose Forage for food on open ground. Bring a meal to the tent on ${camp} for tonight.`,
    ];
  return [
    "5 of 5 · Camp is ready",
    `You have food, water and warmth. Use spare daylight to gather more firewood. Leave time to return to ${camp} before dusk. When you’re done for the day, choose Rest until tomorrow.`,
  ];
}

export function renderCampTutorial(campaign: Campaign) {
  const panel = element("camp-tutorial");
  panel.hidden = campaign.ended;
  if (panel.hidden) return;
  const { game } = campaign.market;
  const camping =
    !campaign.campLearned && campaign.season === "Autumn" && !game.cabins.some((c) => c.complete);
  const plan = plantingPlan(campaign);
  const planting = element("tutorial-planting");
  planting.hidden = !plan.message;
  const heading = document.createElement("strong");
  heading.textContent = plan.heading;
  planting.replaceChildren(heading, " ", plan.message);
  const [step, hint] = camping ? campLesson(campaign) : winterLesson(campaign, plan);
  element("tutorial-step").textContent = camping ? `Camp · ${step}` : step;
  element("tutorial-hint").textContent = hint;
}
