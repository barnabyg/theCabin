import { button, element, heading, paragraph } from "./ui";
import { fireName, fireOf, isTent } from "./night";
import { coordinate, type Homestead } from "./world";
function reserveCount(load: number, stacks: { firewood: number }[]) {
  return stacks.reduce((sum, stock) => sum + stock.firewood, load);
}
export function renderNight(
  game: Homestead,
  render: () => void,
  haltHaul: () => void,
  busy: boolean,
) {
  const box = element("night");
  box.replaceChildren();
  box.hidden = game.planning;
  const night = game.night;
  const stored = game.storageStock?.firewood ?? 0;
  document.body.classList.toggle("after-dark", !!night && !night.outcome);
  if (!night) {
    heading(box, "Before nightfall");
    const { tent } = game;
    const shelter = game.shelter;
    const fire = fireOf(shelter);
    if (!shelter || isTent(shelter)) {
      // The camp so far: the tent, its campfire and the split firewood at hand for the night.
      const camp = tent.pitched ? [game.plot(tent.pitched).stock] : [];
      const firewood = stored + reserveCount(game.load.firewood, camp) + (tent.campfire?.fuel ?? 0);
      paragraph(
        box,
        `Tent · ${tent.pitched ? "Pitched" : "Packed"} · Campfire · ${tent.campfire ? "Built" : "None"} · Firewood at camp · ${Math.min(firewood, 4)}/4`,
      );
    }
    if (shelter && !fire)
      paragraph(box, "Build a campfire beside the tent. Without one the autumn night is too cold.");
    else if (shelter && fire) {
      const local = fire.fuel + reserveCount(game.load.firewood, game.fireStacks(shelter));
      const ready = local + stored;
      paragraph(
        box,
        ready < 4
          ? `Short by ${4 - ready} firewood for four lit watches. Split more logs or bring firewood ${isTent(shelter) ? "to the tent" : "inside"} before nightfall.`
          : !local
            ? `Bring one stored piece to start the ${fireName(shelter)}. The storage area holds enough for all four watches.`
            : `Enough fuel for all four watches.${fire.lit ? "" : ` Add firewood and light the ${fireName(shelter)}.`}`,
      );
    } else if (tent.pitched)
      paragraph(
        box,
        `Be back at the tent on ${coordinate(tent.pitched)} with 4 split firewood before nightfall.`,
      );
    else
      paragraph(
        box,
        "Pitch the tent on open ground and build a campfire beside it. Fell and buck a tree, then split its logs: four lit watches burn 4 firewood.",
      );
    button(
      box,
      `Wait for nightfall · ${game.daylight} min`,
      () => {
        haltHaul();
        game.beginNight();
        render();
      },
      busy,
      { reason: "Haul in progress" },
    );
    return;
  }
  element("clock-label").textContent = night.outcome ? "FIRST NIGHT" : "NIGHT WATCH";
  element("clock").textContent = night.outcome
    ? night.outcome === "dawn"
      ? "Daybreak"
      : "Retreat"
    : `${night.watch + 1} of 4`;
  if (night.outcome) {
    const camp = isTent(night.shelter);
    heading(
      box,
      night.outcome === "dawn" ? `Dawn at the ${camp ? "camp" : "cabin"}` : "Retreat to town",
    );
    paragraph(
      box,
      night.outcome === "dawn"
        ? camp
          ? "First light reaches the river. The campfire kept you warm through the night, and your camp is made."
          : "First light reaches the river. Your shelter kept you warm enough to stay."
        : fireOf(night.shelter)
          ? camp
            ? "The campfire died down. The cold forced you to leave for town."
            : "The hearth gave too little heat. The cold forced you to leave for town."
          : night.shelter
            ? "Without a campfire by the tent, the cold forced you to leave for town."
            : "Without a finished shelter here, the cold forced you to leave for town.",
    );
    button(box, "Start again at daybreak", () => window.location.reload());
    return;
  }
  heading(box, "Night watch");
  const hearth = fireOf(night.shelter);
  const name = fireName(night.shelter);
  const Name = name === "hearth" ? "Hearth" : "Campfire";
  paragraph(
    box,
    `Air · ${String(night.temperature).replace("-", "−")} °C · Warmth · ${night.warmth}/3`,
  );
  if (hearth && night.shelter) {
    const stocks = game.fireStacks(night.shelter);
    const reserve = reserveCount(game.load.firewood, stocks);
    paragraph(box, `${Name} · ${hearth.fuel} firewood · ${hearth.lit ? "Lit" : "Unlit"}`);
    paragraph(box, `Reserve · ${reserve} firewood within reach`);
    if (stored) paragraph(box, `Storage area · ${stored} firewood available to lit fires.`);
    if (!hearth.lit)
      paragraph(
        box,
        hearth.fuel
          ? `Cold ${name}. Light the fuel before the next watch.`
          : reserve
            ? `Cold ${name}. Add split firewood and light it before the next watch.`
            : `Cold ${name}. No split firewood within reach to start it.`,
      );
    else if (hearth.fuel + stored <= 1 && night.watchesLeft > hearth.fuel + stored)
      paragraph(
        box,
        reserve
          ? `Low fuel. Add a piece from your reserve before the ${name} goes out.`
          : "Low fuel. The last piece is burning.",
      );
    for (const job of hearth.tending(game.load, stocks, 0, name))
      button(
        box,
        job.label,
        () => {
          job.run();
          render();
        },
        job.enabled === false,
        { reason: job.reason },
      );
  } else
    paragraph(
      box,
      night.shelter
        ? "No campfire by the tent. The cold seeps through the canvas."
        : "Exposed to the cold. There is no finished cabin or tent at this tile.",
    );
  paragraph(
    box,
    isTent(night.shelter)
      ? "Each watch burns 1 firewood. In the autumn tent a lit campfire only holds your warmth; a cold watch costs 2."
      : "Each watch burns 1 firewood. A cold watch costs 2 warmth.",
  );
  button(box, "Keep watch · 3 hours", () => {
    night.keepWatch();
    render();
  });
}
