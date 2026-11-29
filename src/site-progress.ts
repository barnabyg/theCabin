import { buildingMaterials, cabinStageCount, siteCleared, type Cabin } from "./cabin";
import { project, type Vertex, view } from "./map-camera";
import { plans, type Outbuilding } from "./outbuilding";
import { COLS, coordinate, type Homestead } from "./world";

// A small label over each reserved site: its next stage's materials delivered against needed.
// Field Notes and the cabin guide already give this in text, so the label stays hidden from
// assistive technology and draws its words from a data attribute.

export interface Progress {
  at: Vertex;
  text: string;
  /** Share of the next stage's materials delivered, from 0 to 1. */
  share: number;
}

const readiness = (ready: boolean, cleared: boolean) =>
  ready ? (cleared ? "ready to build" : "clear the site") : undefined;

export function cabinProgress(game: Homestead, cabin: Cabin): Progress | undefined {
  if (cabin.complete) return;
  const needs = buildingMaterials
    .map((material) => ({ material, ...cabin.stageNeeds(material) }))
    .filter(({ need }) => need > 0);
  const have = needs.reduce((sum, n) => sum + n.have, 0),
    need = needs.reduce((sum, n) => sum + n.need, 0);
  const counts = needs.map((n) => `${n.have}/${n.need} ${n.material}`).join(" · ");
  const { width, height } = cabin.size;
  const top = cabin.roofed ? 2.2 : cabin.walled ? 1.15 : 0.45;
  return {
    at: [cabin.origin.x + width / 2, top, cabin.origin.y + height / 2],
    text: `Stage ${cabin.stage + 1}/${cabinStageCount} · ${readiness(have >= need, siteCleared(game, cabin)) ?? counts}`,
    share: need ? have / need : 1,
  };
}

function outbuildingProgress(site: Outbuilding, index: number): Progress | undefined {
  if (site.complete) return;
  const { material, amount } = plans[site.kind];
  return {
    at: [(index % COLS) + 0.5, 0.75, Math.floor(index / COLS) + 0.5],
    text: readiness(site.delivered >= amount, true) ?? `${site.delivered}/${amount} ${material}`,
    share: site.delivered / amount,
  };
}

/** Each unfinished site's label, keyed by its coordinate such as "K4". */
export function siteProgress(game: Homestead) {
  const wanted = new Map<string, Progress>();
  for (const cabin of game.cabins) {
    const progress = cabinProgress(game, cabin);
    if (progress) wanted.set(coordinate(cabin.origin), progress);
  }
  for (const [i, { site }] of game.plots.entries())
    if (site && site.kind !== "Garden") {
      const progress = outbuildingProgress(site, i);
      if (progress) wanted.set(coordinate({ x: i % COLS, y: Math.floor(i / COLS) }), progress);
    }
  return wanted;
}

export function syncSiteProgress(game: Homestead, plane: HTMLElement) {
  const wanted = siteProgress(game);
  for (const label of plane.querySelectorAll<HTMLElement>(".site-progress"))
    if (!wanted.has(label.dataset.site ?? "")) label.remove();
  for (const [site, { at, text, share }] of wanted) {
    let label = plane.querySelector<HTMLElement>(`.site-progress[data-site="${site}"]`);
    if (!label) {
      label = document.createElement("div");
      label.className = "site-progress";
      label.setAttribute("aria-hidden", "true");
      label.dataset.site = site;
      plane.append(label);
    }
    const p = project(at);
    label.style.left = `${(100 * p.x) / view.width}%`;
    label.style.top = `${(100 * p.y) / view.height}%`;
    label.style.setProperty("--share", share.toFixed(3));
    label.dataset.text = text;
    label.classList.toggle("ready", share >= 1);
  }
}
