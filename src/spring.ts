import { type Growing, springGrowing } from "./garden";
import type { Homestead } from "./world";

export const springDays = 6;

export class Spring {
  constructor(readonly lastDay = springDays) {}
  day = 1;
  seeds = { turnip: 2, squash: 2 };
  /** How the scenario's crops grow. */
  growing: Growing = springGrowing;
  won = false;
  get ended() {
    return this.won || this.day > this.lastDay;
  }
  rest() {
    if (!this.ended) this.day++;
  }
}

/**
 * First harvest's goals: a finished well and a finished pantry with the harvest stored in it.
 * The settler camps in the tent, so the scenario needs no cabin.
 */
export function harvestProgress(game: Homestead) {
  const finished = (kind: "Well" | "Pantry") =>
    game.plots.some(({ site }) => site?.kind === kind && "complete" in site && site.complete);
  const stored = game.plots.reduce(
    (total, { site }) => total + (site?.kind === "Pantry" && site.complete ? site.stored : 0),
    0,
  );
  return { well: finished("Well"), pantry: finished("Pantry"), stored };
}
