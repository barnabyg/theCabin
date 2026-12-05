import { buildingMaterials, cabinMinutes, recipeFor } from "./cabin";
import { planFor } from "./outbuilding";
import type { Rules } from "./rules";
import { needsTime } from "./ui";
import type { Homestead, Material } from "./world";

export type PlanKind = Homestead["planKind"];
/** Minutes to prepare a garden on the settler's own tile. Walking there adds to it. */
export const gardenMinutes = 6;

export function buildChoices(): PlanKind[] {
  return ["Cabin", "Garden", "Well", "Pantry", "Covered woodpile"];
}

function needs(kind: PlanKind, rules: Rules) {
  if (kind === "Cabin") return buildingMaterials.map((m) => [m, recipeFor(rules)[m]] as const);
  if (kind === "Garden") return [];
  const { material, amount } = planFor(kind, rules);
  return [[material, amount] as const];
}

/** Hours of building work, shown only under the realistic rules, such as " · 267 h". */
function work(kind: PlanKind, rules: Rules) {
  if (rules !== "realistic" || kind === "Garden") return "";
  const minutes = kind === "Cabin" ? cabinMinutes(rules) : planFor(kind, rules).minutes;
  return ` · ${Math.round(minutes / 60)} h`;
}

/** Why a card cannot start placement now, if it cannot. */
export function cardReason(kind: PlanKind, game: Homestead) {
  return kind === "Garden" ? needsTime(gardenMinutes, game.daylight) : undefined;
}

function recipeLine(kind: PlanKind, rules: Rules, picture: (material: Material) => Node) {
  const required = needs(kind, rules);
  const recipe = document.createDocumentFragment();
  recipe.append("Recipe · ");
  if (!required.length) recipe.append(`Spade, ${gardenMinutes} min`);
  required.forEach(([material, count], index) => {
    if (index) recipe.append(", ");
    const item = document.createElement("span");
    item.className = "stock-item";
    item.append(picture(material), `${count} ${material}`);
    recipe.append(item);
  });
  const duration = work(kind, rules);
  if (duration) {
    const time = document.createElement("span");
    time.className = "recipe-time";
    time.textContent = duration.trimStart();
    recipe.append(" ", time);
  }
  return recipe;
}

function line(parent: HTMLElement, className: string, id: string) {
  const s = document.createElement("small");
  s.className = className;
  s.id = id;
  parent.append(s);
  return s;
}

/**
 * A bar of building cards along the bottom of the map. Each card is a selectable button
 * whose accessible name is the building's name; its recipe, pack count and any
 * disabled reason form its description.
 */
export function startBuildBar(
  host: HTMLElement,
  thumbnail: (canvas: HTMLCanvasElement, kind: PlanKind) => boolean,
  picture: (material: Material) => Node,
  choose: (kind: PlanKind) => void,
) {
  const cards = new Map<
    PlanKind,
    {
      button: HTMLButtonElement;
      canvas: HTMLCanvasElement;
      recipe: HTMLElement;
      pack: HTMLElement;
      reason: HTMLElement;
      drawn: boolean;
    }
  >();
  function card(kind: PlanKind) {
    const existing = cards.get(kind);
    if (existing) return existing;
    const id = `build-card-${kind.toLowerCase().replaceAll(" ", "-")}`;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "build-card";
    button.setAttribute("aria-label", kind);
    const canvas = document.createElement("canvas");
    canvas.className = "build-thumb";
    canvas.setAttribute("aria-hidden", "true");
    // Supersample fine joinery even on a standard-density display.
    canvas.width = 236;
    canvas.height = 128;
    const name = document.createElement("strong");
    name.textContent = kind;
    button.append(canvas, name);
    const entry = {
      button,
      canvas,
      recipe: line(button, "build-recipe", `${id}-recipe`),
      pack: line(button, "build-pack", `${id}-pack`),
      reason: line(button, "build-reason", `${id}-reason`),
      drawn: false,
    };
    button.onclick = () => choose(kind);
    host.append(button);
    cards.set(kind, entry);
    return entry;
  }
  return function render(game: Homestead, kinds: PlanKind[]) {
    host.hidden = !game.planning;
    if (!game.planning) return;
    for (const [kind, entry] of cards) entry.button.hidden = !kinds.includes(kind);
    for (const kind of kinds) {
      const entry = card(kind);
      if (entry.recipe.dataset.rules !== game.rules) {
        entry.recipe.replaceChildren(recipeLine(kind, game.rules, picture));
        entry.recipe.dataset.rules = game.rules;
      }
      const required = needs(kind, game.rules);
      const reason = cardReason(kind, game);
      // Only the pack counts: stock on the ground may already be promised to another site.
      entry.pack.textContent = required.length
        ? `In pack · ${required.map(([m, n]) => `${m} ${game.load[m]}/${n}`).join(" · ")}`
        : "In pack · No materials needed";
      entry.reason.textContent = reason ?? "";
      entry.reason.hidden = !reason;
      entry.button.disabled = !!reason;
      entry.button.setAttribute("aria-pressed", String(game.planKind === kind));
      entry.button.setAttribute(
        "aria-describedby",
        [entry.recipe, entry.pack, ...(reason ? [entry.reason] : [])].map((e) => e.id).join(" "),
      );
      if (reason) entry.button.title = reason;
      else entry.button.removeAttribute("title");
      // Draw the picture the first time the card shows.
      if (!entry.drawn && thumbnail(entry.canvas, kind)) {
        entry.drawn = true;
        entry.canvas.dataset.drawn = "true";
      }
    }
  };
}
