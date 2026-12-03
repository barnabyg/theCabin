import { autumnGrowing, type Growing } from "./garden";

/** The campaign calendar and the seeds carried between days. */
export class GrowingSeason {
  constructor(readonly lastDay: number) {}
  day = 1;
  seeds = { turnip: 0, squash: 0 };
  growing: Growing = autumnGrowing;
  get ended() {
    return this.day > this.lastDay;
  }
  rest() {
    if (!this.ended) this.day++;
  }
}
