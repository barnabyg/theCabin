import { obstructions, singleTile } from "./cabin";
import { plans } from "./outbuilding";
import { button, needsTime, paragraph } from "./ui";
import { coordinate, distance, stockLabel, type Homestead } from "./world";

export function springBuildMenu(
  menu: HTMLElement,
  game: Homestead,
  render: () => void,
  campaign: boolean,
) {
  const choices: Homestead["planKind"][] = ["Cabin", "Garden", "Well", "Pantry"];
  if (campaign) choices.push("Covered woodpile");
  for (const kind of choices)
    button(menu, kind, () => {
      game.planKind = kind;
      game.preview = { ...game.position };
      render();
    });
  if (game.planKind === "Cabin") return;
  const p = game.preview;
  const blocked = obstructions(game, p, singleTile);
  if (game.planKind !== "Garden") {
    const kind = game.planKind;
    const plan = plans[kind];
    paragraph(menu, `${kind} · ${coordinate(p)} · 1 tile · ${plan.purpose}`);
    paragraph(menu, `Recipe · ${plan.amount} ${plan.material} · Held · ${stockLabel(game.load)}`);
    paragraph(
      menu,
      `Delivered · 0 ${plan.material} · Outstanding · ${plan.amount} ${plan.material}`,
    );
    paragraph(menu, blocked.join(" / ") || "Footprint clear");
    return button(
      menu,
      `Reserve ${kind.toLowerCase()}`,
      () => {
        const building = kind === "Well" ? { kind } : { kind, stored: 0 };
        game.plot(p).site = { ...building, delivered: 0, complete: false };
        game.selected = { ...p };
        game.planning = false;
        render();
      },
      !!blocked.length,
      { reason: "Footprint blocked" },
    );
  }
  paragraph(menu, `Garden · ${coordinate(p)} · 1 tile · Prepare soil with the spade`);
  paragraph(menu, blocked.join(" / ") || "Footprint clear");
  const cost = 6 + distance(game.position, p) * game.pace;
  paragraph(menu, `Walk and prepare · ${cost} min`);
  return button(
    menu,
    "Prepare garden",
    () => {
      game.commit({
        label: "Prepare garden",
        minutes: cost,
        run: () => {
          game.position = { ...p };
          game.selected = { ...p };
          game.plot(p).site = { kind: "Garden" };
          game.planning = false;
        },
      });
      render();
    },
    !!blocked.length || cost > game.daylight,
    { reason: blocked.length ? "Footprint blocked" : needsTime(cost, game.daylight) },
  );
}
