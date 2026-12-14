import { blockedSummary, obstructions, singleTile } from "./cabin";
import { gardenMinutes } from "./build-bar";
import { planFor } from "./outbuilding";
import { clockHours } from "./work";
import { button, needsTime, paragraph } from "./ui";
import { distance, stockLabel, type Homestead, type Job } from "./world";

export function singleTileBuildMenu(
  menu: HTMLElement,
  game: Homestead,
  render: () => void,
  takeAction: (job: Job) => Promise<boolean>,
) {
  if (game.planKind === "Cabin") return;
  const p = game.preview;
  const blocked = obstructions(game, p, singleTile);
  menu.dataset.blocked = blocked.join(" / ");
  if (game.planKind !== "Garden") {
    const kind = game.planKind;
    const plan = planFor(kind, game.rules);
    paragraph(menu, `${kind} · 1 tile · ${plan.purpose}`);
    if (kind === "Well")
      paragraph(
        menu,
        "Look for loose stone on the forest floor north, west and east of the clearing.",
      );
    // Realistic outbuildings take hours of work, so their recipe gives them.
    const hours = game.rules === "realistic" ? ` · ${clockHours(plan.minutes)} h of work` : "";
    paragraph(
      menu,
      `Recipe · ${plan.amount} ${plan.material}${hours} · Held · ${stockLabel(game.load)}`,
    );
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
        const rules = game.rules === "realistic" ? { rules: game.rules } : {};
        game.plot(p).site = { ...building, delivered: 0, complete: false, ...rules };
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
    async () => {
      const prepared = await takeAction({
        destination: p,
        label: "Prepare garden",
        kind: "prepare-garden",
        minutes: cost,
        run: () => {
          game.position = { ...p };
          game.selected = { ...p };
          game.plot(p).site = { kind: "Garden" };
          game.planning = false;
        },
      });
      if (prepared) render();
    },
    !!blocked.length || cost > game.daylight,
    { reason: blocked.length ? "Footprint blocked" : needsTime(cost, game.daylight) },
  );
}
