import { buildingMaterials, cabinMinutes, recipeFor } from "./cabin";
import { planFor } from "./outbuilding";
import type { Rules } from "./rules";
import { needsTime } from "./ui";
import type { Homestead } from "./world";

export type PlanKind = Homestead["planKind"];
/** Minutes to prepare a garden on the settler's own tile. Walking there adds to it. */
export const gardenMinutes = 6;

/** The buildings a scenario offers; Making camp's `?build=cabin` test path offers the cabin. */
export function buildChoices(spring: boolean, campaign: boolean): PlanKind[] {
  if (!spring) return ["Cabin"];
  const kinds: PlanKind[] = ["Cabin", "Garden", "Well", "Pantry"];
  if (campaign) kinds.push("Covered woodpile");
  return kinds;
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

function cardText(kind: PlanKind, game: Homestead) {
  const required = needs(kind, game.rules);
  return {
    recipe: required.length
      ? `Recipe · ${required.map(([m, n]) => `${n} ${m}`).join(", ")}${work(kind, game.rules)}`
      : `Recipe · Spade, ${gardenMinutes} min`,
    // Only the pack counts: stock on the ground may already be promised to another site.
    pack: required.length
      ? `In pack · ${required.map(([m, n]) => `${m} ${game.load[m]}/${n}`).join(" · ")}`
      : "In pack · No materials needed",
  };
}

function line(parent: HTMLElement, className: string, id: string) {
  const s = document.createElement("small");
  s.className = className;
  s.id = id;
  parent.append(s);
  return s;
}

/**
 * A bar of building cards along the bottom of the map. Each card is a toggle button
 * whose accessible name is the building's name; its recipe, pack count and any
 * disabled reason form its description.
 */
export function startBuildBar(
  host: HTMLElement,
  thumbnail: (canvas: HTMLCanvasElement, kind: PlanKind) => boolean,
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
    const scale = Math.min(2, Math.ceil(window.devicePixelRatio || 1));
    canvas.width = 120 * scale;
    canvas.height = 64 * scale;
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
      const text = cardText(kind, game);
      const reason = cardReason(kind, game);
      entry.recipe.textContent = text.recipe;
      entry.pack.textContent = text.pack;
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
