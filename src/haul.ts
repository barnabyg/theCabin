import {
  buildingMaterials,
  cabinSize,
  footprintTiles,
  type Cabin,
  type BuildingMaterial,
  type Facing,
} from "./cabin";
import {
  loadedStepFor,
  minutes,
  distance,
  pickup,
  stepFrom,
  pickaxeJob,
  room,
  longestFitting,
  timberJobs,
  type Homestead,
  type Job,
  type Point,
} from "./world";

function stepToward(game: Homestead, target: Point): Job | undefined {
  if (!distance(game.position, target)) return;
  const next = stepFrom(game.position, target);
  return {
    label: "Walking",
    kind: "walk",
    minutes: game.pace,
    run: () => {
      game.position = next;
    },
  };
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

export type WorkOrder = Haul | ClearArea;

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
      const job =
        timber ?? (material && pickup(game.load, plot.stock, material)) ?? pickaxeJob(plot);
      if (job) return stepToward(game, tile) ?? job;
    }
  }
}
