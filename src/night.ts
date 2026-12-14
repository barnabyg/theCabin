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
        kind: "feed-fire",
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

/** Burn tonight's fuel before setting aside the next piece for each lit fire. */
export function burnFires<T extends Pick<Hearth, "fuel" | "lit">>(
  fires: (T | undefined)[],
  pieces: number,
  stores: Pick<Stock, "firewood">[] = [],
) {
  const take = (wanted: number) => {
    let taken = 0;
    for (const store of stores) {
      const drawn = Math.min(wanted - taken, store.firewood);
      store.firewood -= drawn;
      taken += drawn;
    }
    return taken;
  };
  const heated = new Set<T>();
  for (const fire of new Set(fires)) {
    if (!fire?.lit) continue;
    if (fire.fuel < pieces) fire.fuel += take(pieces - fire.fuel);
    if (fire.fuel >= pieces) heated.add(fire);
    fire.fuel = Math.max(0, fire.fuel - pieces);
    fire.lit = fire.fuel > 0;
  }
  for (const fire of heated) {
    if (!fire.lit && take(1)) {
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
/** The occupied fire has first claim on stored firewood. Other lit fires burn overnight too. */
export function nightFires(game: Homestead, shelter: Shelter | undefined) {
  return [
    ...new Set([fireOf(shelter), ...game.cabins.map((cabin) => cabin.hearth), game.tent.campfire]),
  ];
}

export function staysWarm(shelter: Shelter | undefined, season: NightSeason, heated: boolean) {
  return !!shelter && heated && (!isTent(shelter) || season === "Autumn");
}
