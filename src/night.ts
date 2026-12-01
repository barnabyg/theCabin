import type { Cabin } from "./cabin";
import type { Tent } from "./tent";
import type { Homestead, Job, Stock } from "./world";

export class Hearth {
  fuel = 0;
  lit = false;
  /** Feeding and lighting the fire. `name` is what the settler calls it: hearth or campfire. */
  tending(load: Stock, stacks: Stock[], minutes: number, name = "hearth"): Job[] {
    const source = [load, ...stacks].find((stock) => stock.firewood > 0);
    const jobs: Job[] = [
      {
        label: "Add firewood · 1 piece",
        campChange: "feed",
        minutes,
        enabled: !!source,
        reason: "No firewood within reach",
        run: () => {
          if (source && source.firewood > 0) {
            source.firewood--;
            this.fuel++;
          }
        },
      },
    ];
    if (!this.lit)
      jobs.push({
        label: `Light ${name}`,
        campChange: "light",
        kind: "light-hearth",
        minutes,
        enabled: this.fuel > 0,
        reason: `${name[0].toUpperCase()}${name.slice(1)} has no fuel`,
        run: () => {
          this.lit = this.fuel > 0;
        },
      });
    return jobs;
  }
}

/** Burn this watch's or night's fuel before setting aside the next piece for each lit fire. */
export function burnFires<T extends Pick<Hearth, "fuel" | "lit">>(
  fires: (T | undefined)[],
  pieces: number,
  storage?: Pick<Stock, "firewood">,
) {
  const heated = new Set<T>();
  for (const fire of new Set(fires)) {
    if (!fire?.lit) continue;
    if (storage && fire.fuel < pieces) {
      const needed = Math.min(pieces - fire.fuel, storage.firewood);
      fire.fuel += needed;
      storage.firewood -= needed;
    }
    if (fire.fuel >= pieces) heated.add(fire);
    fire.fuel = Math.max(0, fire.fuel - pieces);
    fire.lit = fire.fuel > 0;
  }
  for (const fire of heated) {
    if (!fire.lit && storage && storage.firewood > 0) {
      storage.firewood--;
      fire.fuel = 1;
      fire.lit = true;
    }
  }
  return heated;
}

/** Where the settler spends the night: a finished cabin or the pitched tent. */
export type Shelter = Cabin | Tent;
export type NightSeason = "Spring" | "Summer" | "Autumn" | "Winter" | "Thaw";

export const isTent = (shelter: Shelter | undefined): shelter is Tent =>
  !!shelter && "kind" in shelter && shelter.kind === "tent";
/** The shelter's fire: a cabin's hearth or the tent's campfire, if one has been built. */
export const fireOf = (shelter: Shelter | undefined) =>
  isTent(shelter) ? shelter.campfire : shelter?.hearth;
/** The occupied fire has first claim on marked storage. Other lit fires burn overnight too. */
export function nightFires(game: Homestead, shelter: Shelter | undefined) {
  return [
    ...new Set([fireOf(shelter), ...game.cabins.map((cabin) => cabin.hearth), game.tent.campfire]),
  ];
}

/** What the shelter's fire is called. */
export const fireName = (shelter: Shelter | undefined) => (isTent(shelter) ? "campfire" : "hearth");

/**
 * Warmth gained or lost over one watch of the night. A cabin with a lit hearth always warms
 * the settler. The tent is mild in spring and summer, needs a lit campfire to hold warmth in
 * autumn, and loses warmth in winter and the thaw even beside a fire. Without shelter, or in
 * a cabin with a cold hearth, the night costs two warmth a watch.
 */
export function watchWarmth(shelter: Shelter | undefined, season: NightSeason, fire: boolean) {
  if (!isTent(shelter)) return shelter && fire ? 1 : -2;
  if (season === "Spring" || season === "Summer") return fire ? 1 : 0;
  if (season === "Autumn") return fire ? 0 : -2;
  return fire ? -1 : -2;
}

const temperatures = [0, -3, -6, -9];
export class Night {
  watch = 0;
  warmth = 3;
  outcome: "dawn" | "retreat" | undefined;
  constructor(
    readonly shelter: Shelter | undefined,
    readonly season: NightSeason = "Autumn",
    private readonly storage?: Stock,
  ) {}
  get temperature() {
    return temperatures[Math.min(this.watch, temperatures.length - 1)];
  }
  get watchesLeft() {
    return temperatures.length - this.watch;
  }
  keepWatch() {
    if (this.outcome) return;
    const burning = burnFires([fireOf(this.shelter)], 1, this.storage).size > 0;
    const change = watchWarmth(this.shelter, this.season, burning);
    this.warmth = Math.min(3, Math.max(0, this.warmth + change));
    this.watch++;
    if (!this.warmth) this.outcome = "retreat";
    else if (!this.watchesLeft) this.outcome = "dawn";
  }
}
