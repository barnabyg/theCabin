import { obstructionAt } from "./cabin";
import { Hearth } from "./night";
import { distance, type Homestead, type Job, type LabourKind, type Point } from "./world";

/** Making and breaking camp, which a click on the tile never starts by itself. */
export const campKinds = new Set<LabourKind | undefined>([
  "pitch-tent",
  "build-campfire",
  "strike-tent",
]);

export const tentMinutes = { pitch: 45, strike: 20, campfire: 15 };

/**
 * The settler's canvas ridge tent. It is gear, not a material: packed, it rides on the pack
 * without taking any of its room. Pitched, it shelters the settler on its tile, and a
 * campfire in front of it burns split firewood as a hearth does.
 */
export class Tent {
  readonly kind = "tent";
  /** Where the tent stands, or undefined while it is packed. */
  pitched?: Point;
  campfire?: Hearth;
  contains(p: Point) {
    return !!this.pitched && !distance(this.pitched, p);
  }
}

/** Why the tent cannot go up on a tile, or undefined on open ground. */
export function pitchBlocked(game: Homestead, p: Point) {
  return obstructionAt(game, p) ?? (game.plot(p).stock.logs ? "Logs" : undefined);
}

/** Pitching and striking the tent, and building and tending its campfire, where the settler stands. */
export function tentJobs(game: Homestead): Job[] {
  const { tent } = game;
  const p = { ...game.position };
  if (!tent.pitched) {
    const blocked = pitchBlocked(game, p);
    return [
      {
        label: "Pitch tent",
        campChange: "pitch",
        kind: "pitch-tent",
        minutes: tentMinutes.pitch,
        enabled: !blocked,
        reason: `Needs open ground · ${blocked}`,
        run: () => {
          tent.pitched = p;
        },
      },
    ];
  }
  if (!tent.contains(p)) return [];
  const jobs: Job[] = [];
  const fire = tent.campfire;
  if (fire) jobs.push(...fire.tending(game.load, [game.plot(p).stock], 1, "campfire"));
  else
    jobs.push({
      label: "Build campfire",
      campChange: "build-fire",
      kind: "build-campfire",
      minutes: tentMinutes.campfire,
      run: () => {
        tent.campfire = new Hearth();
      },
    });
  jobs.push({
    label: "Strike tent",
    campChange: "pack",
    kind: "strike-tent",
    minutes: tentMinutes.strike,
    run: () => {
      // The fire is put out and its unburnt wood left on the ground.
      game.plot(p).stock.firewood += fire?.fuel ?? 0;
      tent.pitched = undefined;
      tent.campfire = undefined;
    },
  });
  return jobs;
}
