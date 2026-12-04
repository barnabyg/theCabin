import { plotTiles } from "./map-grid";
import { buildingMaterials, cabinStageCount, siteCleared, type Cabin } from "./cabin";
import type { Vertex } from "./mesh";
import { sitePlan, type Outbuilding } from "./outbuilding";
import { hoursDone } from "./work";
import { coordinate, type Homestead } from "./world";

// A small label over each reserved site: its next stage's materials delivered against needed,
// then, for a cabin ready to build, the stage's hours done against hours needed.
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
  // Once the materials are in and the site is clear, the label counts the stage's hours instead.
  const ready = readiness(have >= need, siteCleared(game, cabin));
  return {
    at: [cabin.origin.x + width / 2, top, cabin.origin.y + height / 2],
    text: `Stage ${cabin.stage + 1}/${cabinStageCount} · ${ready === "ready to build" ? cabin.stageWork : (ready ?? counts)}`,
    share: need ? have / need : 1,
  };
}

function outbuildingProgress(site: Outbuilding, index: number): Progress | undefined {
  if (site.complete) return;
  const { material, amount, minutes } = sitePlan(site);
  const ready = readiness(site.delivered >= amount, true);
  // A realistic site, once supplied, counts its hours done against hours needed.
  const work = ready && site.rules ? hoursDone(site.worked ?? 0, minutes) : ready;
  return {
    at: [plotTiles[index].x + 0.5, 0.75, plotTiles[index].y + 0.5],
    text: work ?? `${site.delivered}/${amount} ${material}`,
    share: site.delivered / amount,
  };
}

/** Each unfinished site's label, keyed by its coordinate such as "P9". */
export function siteProgress(game: Homestead) {
  const wanted = new Map<string, Progress>();
  for (const cabin of game.cabins) {
    const progress = cabinProgress(game, cabin);
    if (progress) wanted.set(coordinate(cabin.origin), progress);
  }
  for (const [i, { site }] of game.plots.entries())
    if (site && site.kind !== "Garden") {
      const progress = outbuildingProgress(site, i);
      if (progress) wanted.set(coordinate(plotTiles[i]), progress);
    }
  return wanted;
}
