import { button, element, heading, paragraph } from "./ui";
import { fireName, fireOf, isTent } from "./night";
import type { Homestead } from "./world";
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
  document.body.classList.toggle("after-dark", !!night && !night.outcome);
  if (!night) {
    heading(box, "Before nightfall");
    const shelter = game.shelter;
    const fire = fireOf(shelter);
    if (shelter && !fire)
      paragraph(box, "Build a campfire beside the tent. Without one the autumn night is too cold.");
    else if (shelter && fire) {
      const ready = fire.fuel + reserveCount(game.load.firewood, game.fireStacks(shelter));
      paragraph(
        box,
        ready < 4
          ? `Short by ${4 - ready} firewood for four lit watches. Split more logs or bring firewood ${isTent(shelter) ? "to the tent" : "inside"} before nightfall.`
          : `Enough fuel for all four watches. Add firewood and light the ${fireName(shelter)}.`,
      );
    } else
      paragraph(
        box,
        "Stand inside a finished cabin, or by the pitched tent and its campfire, with 4 split firewood before nightfall.",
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
        ? "First light reaches the river. Your shelter kept you warm enough to stay."
        : fireOf(night.shelter)
          ? `The ${fireName(night.shelter)} gave too little heat. The cold forced you to leave for town.`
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
    if (!hearth.lit)
      paragraph(
        box,
        hearth.fuel
          ? `Cold ${name}. Light the fuel before the next watch.`
          : reserve
            ? `Cold ${name}. Add split firewood and light it before the next watch.`
            : `Cold ${name}. Your split firewood is exhausted.`,
      );
    else if (hearth.fuel <= 1 && night.watchesLeft > hearth.fuel)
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
