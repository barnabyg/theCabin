import { plotTiles } from "./map-grid";
import { element } from "./ui";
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
  return `Right-click ${coordinate(source)} to walk there, or use the arrow keys. ${job}.`;
}

function lesson(game: Homestead) {
  const { tent, night } = game;
  const fire = tent.campfire;
  if (night?.outcome === "dawn")
    return [
      "Tutorial complete",
      "You kept warm until dawn. Choose First winter to take your camp skills into the campaign.",
    ];
  if (night?.outcome)
    return [
      "Try the night again",
      "Choose Start again at daybreak. Bring four split firewood to the tent before waiting for nightfall.",
    ];
  if (night) {
    const reserve =
      game.load.firewood + (tent.pitched ? game.plot(tent.pitched).stock.firewood : 0);
    const hint =
      night.shelter !== tent || !fire
        ? "Keep watch to see how the cold affects your warmth."
        : !fire.lit && fire.fuel
          ? "Light campfire before you keep watch."
          : reserve && fire.fuel < night.watchesLeft
            ? "Choose Add firewood to feed the campfire before the next watch."
            : "Choose Keep watch. Each watch burns one piece of firewood.";
    return [`5 of 5 · Keep warm until dawn · Watch ${night.watch + 1}`, hint];
  }
  if (!tent.pitched)
    return [
      "1 of 5 · Pitch your tent",
      "Choose Pitch tent in Field notes. The starting tile G6 is open ground.",
    ];
  const camp = coordinate(tent.pitched);
  if (!fire)
    return [
      "2 of 5 · Build a campfire",
      `At your tent on ${camp}, choose Build campfire. The fire will keep you warm through the autumn night.`,
    ];
  const ready = game.plot(tent.pitched).stock.firewood + game.load.firewood + fire.fuel;
  if (ready < 4) return [`3 of 5 · Gather firewood · ${ready}/4`, fuelHint(game, camp)];
  const hint = !tent.contains(game.position)
    ? `Walk back to the tent on ${camp} so you spend the night under shelter.`
    : !fire.fuel
      ? "Choose Add firewood to put a piece on the campfire."
      : !fire.lit
        ? "Choose Light campfire. You can add the rest of the fuel now or between watches."
        : "Choose Wait for nightfall here at the tent to begin the first watch.";
  return ["4 of 5 · Prepare for nightfall", hint];
}

export function renderCampTutorial(game: Homestead) {
  const [step, hint] = lesson(game);
  element("tutorial-step").textContent = step;
  element("tutorial-hint").textContent = hint;
}
