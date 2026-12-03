import {
  buildingMaterials,
  cabinSize,
  footprintTiles,
  siteCleared,
  type Cabin,
  type BuildingMaterial,
  type Facing,
} from "./cabin";
import { isTent, type Shelter } from "./night";
import { tentMinutes } from "./tent";
import { gatherStoneJob } from "./woodlot";
import {
  loadedStepFor,
  minutes,
  stepMinutes,
  distance,
  pickup,
  stepFrom,
  pickaxeJob,
  room,
  longestFitting,
  timberJobs,
  timberTask,
  type Homestead,
  type Job,
  type Point,
} from "./world";

function stepToward(game: Homestead, target: Point): Job | undefined {
  if (!distance(game.position, target)) return;
  return { ...game.walkJob(stepFrom(game.position, target)), label: "Walking" };
}

abstract class Order {
  paused = false;
  finished = false;
  abstract next(game: Homestead): Job | undefined;
  /** What the settler is told when the next step does not fit in the daylight left. */
  protected shortOfDaylight(_job: Job) {
    return "Insufficient daylight for the next haul step.";
  }
  advance(game: Homestead) {
    if (this.paused || this.finished) return;
    const job = this.next(game);
    if (!job) {
      this.finished = true;
      return;
    }
    if (game.daylight < job.minutes || job.enabled === false) {
      this.paused = true;
      game.message =
        job.enabled === false ? "Make room in the pack to resume." : this.shortOfDaylight(job);
      return;
    }
    game.commit(job);
    game.selected = { ...game.position };
    this.finished = !this.next(game);
  }
}

export type WorkOrder = Haul | ClearArea | WorkUntilDone;

export class Haul extends Order {
  constructor(
    readonly source: Point,
    readonly cabin: Cabin,
    readonly material: BuildingMaterial,
  ) {
    super();
  }
  get firstTripMinutes() {
    return (
      2 * minutes.transfer +
      distance(this.source, this.cabin.deliverySpot) * loadedStepFor(this.material)
    );
  }
  get repeatTripMinutes() {
    return (
      this.firstTripMinutes + distance(this.source, this.cabin.deliverySpot) * minutes.emptyStep
    );
  }
  next(game: Homestead): Job | undefined {
    const needed = this.cabin.remaining(this.material);
    if (needed === 0) return;
    const loaded = game.load[this.material] > 0;
    const target = loaded ? this.cabin.deliverySpot : this.source;
    if (
      !loaded &&
      (game.plot(this.source).stock[this.material] === 0 || !room(game.load, this.material))
    )
      return;
    const step = stepToward(game, target);
    if (step) return step;
    if (loaded) return this.cabin.delivery(game.load);
    const pile = game.plot(this.source).stock;
    const amount = Math.min(room(game.load, this.material), needed, pile[this.material]);
    return {
      label: `Load ${this.material}`,
      paceAfter: loadedStepFor(this.material),
      minutes: minutes.transfer,
      run: () => {
        game.load[this.material] += amount;
        pile[this.material] -= amount;
      },
    };
  }
}

export class ClearArea extends Order {
  constructor(
    readonly origin: Point,
    readonly storage: Point,
    readonly facing: Facing = "south",
  ) {
    super();
  }
  get size() {
    return cabinSize(this.facing);
  }
  protected shortOfDaylight(job: Job) {
    return `Not enough daylight left for the next step, ${job.label.split(" · ")[0].toLowerCase()} (${job.minutes} min). Resume clearing tomorrow.`;
  }

  next(game: Homestead): Job | undefined {
    if (buildingMaterials.some((m) => game.load[m])) {
      return (
        stepToward(game, this.storage) ?? {
          label: "Store building materials",
          paceAfter: stepMinutes({ ...game.load, logs: 0, stone: 0 }),
          kind: "set-down",
          minutes: minutes.transfer,
          run: () => {
            const pile = game.plot(this.storage).stock;
            for (const material of buildingMaterials) {
              pile[material] += game.load[material];
              game.load[material] = 0;
            }
          },
        }
      );
    }
    for (const tile of footprintTiles(this.origin, this.size)) {
      const plot = game.plot(tile);
      // Long timber work runs as far as daylight allows; a fresh start waits for a new day.
      const timbers = timberJobs(plot, game.daylight);
      const timber = longestFitting(timbers, game.daylight) ?? timbers[0];
      const material = buildingMaterials.find((m) => plot.stock[m]);
      // Gravel-bar stone is gathered one at a time onto the tile, then stored like quarried rock.
      const job =
        timber ??
        (material && pickup(game.load, plot.stock, material)) ??
        pickaxeJob(plot) ??
        gatherStoneJob(plot);
      if (job) return stepToward(game, tile) ?? job;
    }
  }
}

/** The shelter nearest `from`, the pitched tent or a finished cabin, and its nearest tile. */
export function nearestShelter(
  game: Homestead,
  from: Point,
  available: (shelter: Shelter) => boolean = () => true,
) {
  const places: { tile: Point; shelter: Shelter }[] = [
    ...(game.tent.pitched && available(game.tent)
      ? [{ tile: game.tent.pitched, shelter: game.tent }]
      : []),
    ...game.cabins
      .filter((cabin) => cabin.complete && available(cabin))
      .flatMap((cabin) =>
        footprintTiles(cabin.origin, cabin.size).map((tile) => ({ tile, shelter: cabin })),
      ),
  ];
  return places.sort((a, b) => distance(from, a.tile) - distance(from, b.tile))[0];
}

/** A player walking home may click any tile of the cabin. Once inside, they can rest here. */
export function manualReturnSteps(from: Point, place: { tile: Point; shelter: Shelter }) {
  const { shelter, tile } = place;
  if (shelter.contains(from)) return 0;
  if (isTent(shelter)) return distance(from, tile);
  return Math.max(...footprintTiles(shelter.origin, shelter.size).map((p) => distance(from, p)));
}

/** Daylight a work order leaves for the evening when tonight needs preparing for. */
export const eveningMinutes = 60;

/**
 * A work order that puts in each day's work on one resumable task until it is done. It works
 * until the daylight left is only enough to walk back to shelter, walks there and then marks
 * `dusk`, and the campaign decides whether the settler rests and carries on at dawn. A step
 * that cannot go ahead pauses the order with the reason as the status message, so the player
 * can put it right and resume.
 */
export abstract class WorkUntilDone extends Order {
  /** Set when the day's work is over and the settler is at shelter. The caller clears it. */
  dusk = false;
  /**
   * Why tonight should not be slept through in `shelter`, such as a missed ration or the
   * campaign's last day. The order then stops with daylight left to prepare.
   */
  nightCheck?: (shelter: Shelter | undefined) => string | undefined;
  /** Time to prepare for a warned night, starting from camp with the given walking pace. */
  preparationMinutes?: (shelter: Shelter | undefined, camp: Point, pace: number) => number;
  /** The task's name, such as "Raise wall posts". */
  abstract readonly title: string;
  /** Where the order works. */
  abstract readonly site: Point;
  abstract done(game: Homestead): boolean;
  /** The next step toward the goal with `budget` minutes to spend, or why the order must stop. */
  protected abstract work(game: Homestead, budget: number): Job | string;
  /** Of a resumable task's jobs, the longest that fits the budget, else the first. */
  protected spell(jobs: Job[], budget: number) {
    return longestFitting(jobs, budget) ?? jobs[0];
  }
  /** The next job, "dusk" when the day's work is over, the reason to stop, or none when done. */
  step(game: Homestead): Job | string | undefined {
    if (this.done(game)) return;
    const place =
      nearestShelter(game, game.position, (shelter) => !this.nightCheck?.(shelter)) ??
      nearestShelter(game, game.position);
    const shelter = place?.tile;
    const warning = this.nightCheck?.(place?.shelter);
    // Keep the walk back to shelter in hand, or the time to pitch the tent when there is none,
    // and an evening to prepare when tonight needs it.
    const preparation = (pace: number) =>
      warning
        ? (this.preparationMinutes?.(place?.shelter, shelter ?? game.position, pace) ??
          eveningMinutes)
        : 0;
    const reserve =
      (shelter ? distance(game.position, shelter) * game.pace : tentMinutes.pitch) +
      preparation(game.pace);
    const budget = game.daylight - reserve;
    const job = this.work(game, budget);
    if (typeof job === "string") return job;
    if (job.enabled === false) return job.reason ?? "This step cannot be done now.";
    const paceAfter = job.paceAfter ?? game.pace;
    const returnTime = shelter
      ? distance(job.destination ?? game.position, shelter) * paceAfter
      : tentMinutes.pitch;
    if (job.minutes + returnTime + preparation(paceAfter) <= game.daylight) return job;
    if (warning) return warning;
    if (!shelter)
      return `Dusk is near and there is no shelter. Pitch the tent on open ground (${tentMinutes.pitch} min) or finish a cabin, then choose Resume work.`;
    if (!distance(game.position, shelter)) return "dusk";
    const walk = stepToward(game, shelter);
    if (walk && walk.minutes <= game.daylight) return { ...walk, label: "Walking to shelter" };
    return "Not enough daylight left to reach shelter. Rest, then choose Resume work.";
  }
  next(game: Homestead) {
    const step = this.step(game);
    return typeof step === "string" ? undefined : step;
  }
  advance(game: Homestead) {
    if (this.paused || this.finished) return;
    const step = this.step(game);
    if (step === "dusk") {
      this.dusk = true;
      return;
    }
    if (typeof step === "string") {
      this.paused = true;
      game.message = step;
      return;
    }
    if (step) {
      game.commit(step);
      game.selected = { ...game.position };
    }
    if (this.done(game)) {
      this.finished = true;
      game.message = `${this.title} done.`;
    } else if (!game.daylight && this.step(game) === "dusk") {
      // With no daylight left, end the day now, before the campaign's own dusk can.
      this.dusk = true;
    }
  }
}

/** Work on a cabin until its next stage is done, fetching the stage's materials from storage. */
export class BuildStage extends WorkUntilDone {
  readonly stage: number;
  readonly title: string;
  constructor(readonly cabin: Cabin) {
    super();
    this.stage = cabin.stage;
    this.title = cabin.nextStage?.label ?? "Cabin";
  }
  get site() {
    return this.cabin.origin;
  }
  done() {
    return this.cabin.stage !== this.stage;
  }
  protected work(game: Homestead, budget: number): Job | string {
    const { cabin } = this;
    const next = cabin.nextStage;
    if (!next) return "The cabin is complete.";
    if (!siteCleared(game, cabin))
      return "The cabin site is not clear. Clear it, then choose Resume work.";
    if (!cabin.stageSupplied) {
      const delivery = cabin.delivery(game.load);
      if (delivery) return stepToward(game, cabin.deliverySpot) ?? delivery;
      const material = buildingMaterials.find((m) => cabin.delivered[m] < next[m]) ?? "logs";
      const short = next[material] - cabin.delivered[material];
      const pile = game.storage && game.plot(game.storage).stock;
      if (!game.storage || !pile?.[material])
        return `Missing material · ${this.title} needs ${short} more ${material === "logs" && short === 1 ? "log" : material}. Bring them to the cabin, then choose Resume work.`;
      if (!room(game.load, material))
        return `Make room in the pack to fetch ${material} from storage, then choose Resume work.`;
      return stepToward(game, game.storage) ?? pickup(game.load, pile, material);
    }
    const site = cabin.contains(game.position) ? game.position : cabin.deliverySpot;
    return stepToward(game, site) ?? this.spell(cabin.buildJobs(Math.max(0, budget)), budget);
  }
}

/** Limb and buck a felled tree, or clear a stump, however many days it takes. */
export class TimberWork extends WorkUntilDone {
  readonly title: string;
  constructor(
    readonly site: Point,
    readonly timber: "Felled" | "Stump",
  ) {
    super();
    this.title = timber === "Felled" ? "Limb and buck" : "Clear stump";
  }
  done(game: Homestead) {
    return game.plot(this.site).timber !== this.timber;
  }
  protected work(game: Homestead, budget: number): Job | string {
    const plot = game.plot(this.site);
    if (!timberTask(plot)) return "Nothing left to work here.";
    return stepToward(game, this.site) ?? this.spell(timberJobs(plot, Math.max(0, budget)), budget);
  }
}
