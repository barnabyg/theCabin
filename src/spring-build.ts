import { blockedSummary, obstructions, singleTile } from "./cabin";
import { gardenMinutes } from "./build-bar";
import { plans } from "./outbuilding";
import { button, needsTime, paragraph } from "./ui";
import { distance, stockLabel, type Homestead } from "./world";

export function springBuildMenu(menu: HTMLElement, game: Homestead, render: () => void) {
  if (game.planKind === "Cabin") return;
  const p = game.preview;
  const blocked = obstructions(game, p, singleTile);
  menu.dataset.blocked = blocked.join(" / ");
  if (game.planKind !== "Garden") {
    const kind = game.planKind;
    const plan = plans[kind];
    paragraph(menu, `${kind} · 1 tile · ${plan.purpose}`);
    paragraph(menu, `Recipe · ${plan.amount} ${plan.material} · Held · ${stockLabel(game.load)}`);
    paragraph(
      menu,
      `Delivered · 0 ${plan.material} · Outstanding · ${plan.amount} ${plan.material}`,
    );
    paragraph(menu, blockedSummary(blocked) || "Footprint clear");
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
  paragraph(menu, "Garden · 1 tile · Prepare soil with the spade");
  paragraph(menu, blockedSummary(blocked) || "Footprint clear");
  const cost = gardenMinutes + distance(game.position, p) * game.pace;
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
