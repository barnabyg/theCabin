import type { Shelter } from "./night";
import { Tent, tentJobs } from "./tent";
import type { Garden } from "./garden";
import type { Outbuilding, OutbuildingKind } from "./outbuilding";
import { Cabin, cabinSize, clearable, obstructions, siteCleared, type Facing } from "./cabin";
import type { Rules } from "./rules";

import { splitJobs } from "./firewood";
import { gatherStoneJob, plantEdges } from "./woodlot";
import { remainingWork, workJob, workJobs, type Resumable, type Task } from "./work";

import { plotIndex, plotTiles, forestTiles, land, type Point } from "./map-grid";
export { COLS, LAND_ROWS, coordinate, land, type Point } from "./map-grid";

export const CAPACITY = 2;
export const pailDrinks = 4;
export const minutes = { emptyStep: 1, loadedStep: 2, dragStep: 3, transfer: 1 };
// The heavy building materials lead, heaviest first: a set-down's sound follows the first.
const materials = ["logs", "stone", "firewood", "water", "wateringCan", "food", "fur"] as const;
export type Material = (typeof materials)[number];
export type Stock = Record<Material, number>;
/**
 * What stands or lies on a plot. A felled tree lies from its stump until it is limbed and bucked
 * into logs; the stump then stays until it is cleared.
 */
export type Timber = "Tree" | "Felled" | "Stump";
export interface Plot {
  forageReadyDay?: number;
  rawStone?: number;
  /** Loose stone left to gather on a gravel-bar tile of the stream bank. */
  looseStone?: number;
  site?: Garden | Outbuilding;
  timber: Timber | null;
  /**
   * Minutes already worked on the plot's timber, such as limbing and bucking a felled tree.
   * Saves made before resumable timber work have none, and none is kept while no work is under
   * way.
   */
  worked?: number;
  stock: Stock;
}
/** How a plot's timber reads in field notes and obstruction lists. */
export const timberName = (timber: Timber) => (timber === "Felled" ? "Felled tree" : timber);
// A plan's preview starts on open ground at P9.
export const startSite = { x: 10, y: 3 };
export const freshStock = (): Stock => ({
  logs: 0,
  stone: 0,
  firewood: 0,
  water: 0,
  wateringCan: 0,
  food: 0,
  fur: 0,
});
export const quantity = (s: Stock) => materials.reduce((total, material) => total + s[material], 0);
/**
 * How many more of `material` the pack can take. A log is a 5–6 m stem section, dragged on its
 * own: it fills the pack, and nothing joins it. Older saves may still hold two logs; they stay in
 * the pack until set down.
 */
export function room(load: Stock, material: Material) {
  const held = quantity(load);
  if (load.logs) return 0;
  if (material === "logs") return held ? 0 : 1;
  // A food basket or water container occupies both hands. Only its own contents can be added.
  const container = material === "food" || material === "water" || material === "wateringCan";
  if (container ? held !== load[material] : load.food || load.water || load.wateringCan) return 0;
  return Math.max(0, (material === "water" ? pailDrinks : CAPACITY) - held);
}
export const packCapacity = (load: Stock) => (load.logs ? 1 : load.water ? pailDrinks : CAPACITY);
/** Minutes per tile carrying `load`: dragging a log is slowest. */
export const stepMinutes = (load: Stock) =>
  load.logs ? minutes.dragStep : quantity(load) ? minutes.loadedStep : minutes.emptyStep;
/** Minutes per tile with a load of `material`. */
export const loadedStepFor = (material: Material) =>
  material === "logs" ? minutes.dragStep : minutes.loadedStep;
const materialName = (material: string) =>
  material === "wateringCan" ? "watering can" : material === "water" ? "drinking pail" : material;
export const stocked = (s: Stock) => materials.filter((k) => s[k] > 0);
export function amountLabel(k: Material, n: number) {
  if (k === "wateringCan") return `Watering can · ${n} measure${n === 1 ? "" : "s"}`;
  if (k === "water") return `Drinking pail · ${n} drink${n === 1 ? "" : "s"}`;
  return `${n} ${k === "logs" && n === 1 ? "log" : k}`;
}
export const stockLabel = (s: Stock) =>
  stocked(s)
    .map((k) => amountLabel(k, s[k]))
    .join(", ") || "Empty";
export const distance = (a: Point, b: Point) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
// The settler walks along x first, then along y.
export function stepFrom(from: Point, target: Point): Point {
  return {
    x: from.x + Math.sign(target.x - from.x),
    y: from.y + (target.x === from.x ? Math.sign(target.y - from.y) : 0),
  };
}
export function walkRoute(from: Point, target: Point) {
  const route = [from];
  while (distance(route[route.length - 1], target))
    route.push(stepFrom(route[route.length - 1], target));
  return route;
}
export const streamBank = (p: Point) => land(p) && !land({ x: p.x, y: p.y + 1 });
/** What a committed job looked and sounded like. Presentation only. */
/** Kinds only choose a job's sound and effects; they change no rules, minutes or saves. */
export type LabourKind =
  | "fell"
  | "buck"
  | "split"
  | "set-down"
  | "light-hearth"
  | "walk"
  | "dig"
  | "mine"
  | "build"
  | "water"
  | "pitch-tent"
  | "strike-tent"
  | "build-campfire"
  | "feed-fire"
  | "prepare-garden"
  | "sow"
  | "harvest"
  | "fill-water"
  | "forage"
  | "trapline"
  | "market";
/** Which cabin stage or outbuilding a "build" job works on. Presentation only. */
export type BuildStage =
  | "footings"
  | "walls"
  | "roof"
  | "daub"
  | "hearth"
  | "well"
  | "woodpile"
  | "pantry";
export interface Labour {
  kind?: LabourKind;
  stage?: BuildStage;
  /** Whether this job completed its task, such as the last minutes of a cabin stage. */
  finished?: boolean;
  /** Where the settler stands once the job is done. */
  tile: Point;
  minutes: number;
  /** Materials that came into being on the map or in the pack. */
  gains: [Material, number][];
  /** What a set-down or delivery took out of the pack, heaviest first, as `materials` lists them. */
  setDown?: Material[];
}
export interface Job {
  label: string;
  kind?: LabourKind;
  stage?: BuildStage;
  /** Whether running this job completes its task. Presentation only. */
  finishes?: boolean;
  /** Where a walk ends and how fast the settler can walk home after a load change. */
  destination?: Point;
  paceAfter?: number;
  campChange?: "pitch" | "build-fire" | "feed" | "light" | "pack";
  /** By default a right-click can do the tile's only available job, even after walking. */
  rightClick?: "when-standing-here" | "never";
  minutes: number;
  run: () => void;
  enabled?: boolean;
  /** Why the job is unavailable while `enabled` is false. Presentation only. */
  reason?: string;
}
/** Minutes of timber work, from the research note's lone-settler figures. */
export const timberMinutes = { fell: 35, buck: 90, grub: 300 } as const;
/** Logs a felled tree yields once limbed and bucked. */
export const logsPerTree = 2;
/** A plot's timber progress as resumable work. No progress is kept on the plot while it is 0. */
function timberProgress(plot: Plot): Resumable {
  return {
    get worked() {
      return plot.worked ?? 0;
    },
    set worked(minutes: number) {
      if (minutes) plot.worked = minutes;
      else delete plot.worked;
    },
  };
}
/**
 * The resumable task a plot's timber offers: limbing and bucking a felled tree, or digging out
 * and cutting the roots of a stump with the spade.
 */
export function timberTask(plot: Plot): Task | undefined {
  if (plot.timber === "Felled")
    return {
      label: `Limb and buck ${logsPerTree} logs`,
      kind: "buck",
      total: timberMinutes.buck,
      complete: () => {
        plot.timber = "Stump";
        plot.stock.logs += logsPerTree;
      },
    };
  if (plot.timber === "Stump")
    return {
      kind: "dig",
      label: "Clear stump with spade",
      total: timberMinutes.grub,
      complete: () => {
        plot.timber = null;
      },
    };
}
/**
 * The jobs a plot's timber offers. Felling is a single job and leaves the felled tree lying on
 * the plot. Bucking continues until done or dusk. Stump clearing also offers hourly work.
 */
export function timberJobs(tile: Plot, daylight: number): Job[] {
  if (tile.timber === "Tree")
    return [
      {
        label: "Fell tree",
        kind: "fell",
        minutes: timberMinutes.fell,
        run: () => {
          tile.timber = "Felled";
          delete tile.worked;
        },
      },
    ];
  const task = timberTask(tile);
  if (!task) return [];
  const progress = timberProgress(tile);
  if (tile.timber === "Felled") {
    const remaining = remainingWork(progress, task.total);
    if (!remaining) return [];
    if (daylight > 0 && daylight < remaining)
      return [workJob(progress, task, daylight, "Limb and buck until dusk")];
    return [workJob(progress, task, remaining, task.label)];
  }
  return workJobs(progress, task, daylight);
}
/** The longest job that can run now, such as finishing a task rather than working an hour. */
export function longestFitting(jobs: Job[], daylight: number) {
  let best: Job | undefined;
  for (const job of jobs)
    if (job.enabled !== false && job.minutes <= daylight && (!best || job.minutes > best.minutes))
      best = job;
  return best;
}
export function pickaxeJob(plot: Plot): Job | undefined {
  const yieldStone = plot.rawStone;
  if (!yieldStone) return;
  return {
    kind: "mine",
    label: `Work rock with pickaxe · ${yieldStone} stone`,
    minutes: 3 * yieldStone,
    run: () => {
      plot.stock.stone += yieldStone;
      delete plot.rawStone;
    },
  };
}
export function pickup(load: Stock, pile: Stock, material: Material): Job {
  const amount = Math.min(room(load, material), pile[material]);
  return {
    label: `Pick up ${materialName(material)}`,
    // Food and the drinking pail are left where they were set down, often at camp, so walking
    // over them by right-click does not take them up by surprise.
    ...((material === "food" || material === "water") && { rightClick: "never" as const }),
    paceAfter: loadedStepFor(material),
    minutes: minutes.transfer,
    enabled: amount > 0,
    reason: pile[material] ? "Pack full" : `No ${material} here`,
    run: () => {
      pile[material] -= amount;
      load[material] += amount;
    },
  };
}
/** What may be set down on a finished site of each kind. Other ground takes anything. */
const siteHolds: Record<string, readonly Material[]> = {
  Pantry: ["food", "water"],
  "Covered woodpile": ["firewood"],
  Well: ["water", "wateringCan"],
  Garden: ["food", "water", "wateringCan"],
};
const holdName = (material: Material) =>
  material === "water" || material === "wateringCan"
    ? `the ${materialName(material)}`
    : materialName(material);
export class Homestead {
  storage?: Point;
  get storageStock() {
    return this.storage && this.plot(this.storage).stock;
  }
  position: Point = { x: 6, y: 5 };
  selected: Point = { ...this.position };
  plots: Plot[] = plotTiles.map(() => ({
    timber: null,
    stock: freshStock(),
  }));
  cabins: Cabin[] = [];
  /** The recipe new cabins and outbuildings are built to. Each keeps the rules it began under. */
  rules: Rules = "quick";
  preview: Point = { ...startSite };
  planning = false;
  planKind: "Cabin" | "Garden" | OutbuildingKind = "Cabin";
  planFacing: Facing = "south";
  /** The settler starts with the tent in the pack. */
  tent = new Tent();
  /** A finished cabin the settler stands in, or else the pitched tent on the settler's tile. */
  get shelter(): Shelter | undefined {
    return (
      this.cabins.find((cabin) => cabin.complete && cabin.contains(this.position)) ??
      (this.tent.contains(this.position) ? this.tent : undefined)
    );
  }
  /** The ground stacks a shelter's fire is fed from: the cabin floor, or the tent's tile. */
  fireStacks(shelter: Shelter) {
    return shelter instanceof Tent
      ? shelter.pitched
        ? [this.plot(shelter.pitched).stock]
        : []
      : this.cabinStacks(shelter);
  }
  cabinStacks(cabin: Cabin) {
    return this.plots.filter((_, i) => cabin.contains(plotTiles[i])).map((plot) => plot.stock);
  }
  // Reserve the previewed footprint. With `clearing`, trees and rock may remain to be cleared.
  reserve(clearing = false) {
    const size = cabinSize(this.planFacing);
    if (
      clearing
        ? !clearable(this, this.preview, size)
        : obstructions(this, this.preview, size).length
    )
      return;
    this.cabins.push(new Cabin({ ...this.preview }, this.planFacing, this.rules));
    this.selected = { ...this.preview };
    this.planning = false;
    this.message = "Cabin footprint reserved.";
  }
  load = freshStock();
  daylight = 360;
  message = "Daybreak. Select a tile to inspect the clearing.";
  constructor() {
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [3, 0],
      [4, 0],
      [7, 0],
      [12, 0],
      [14, 0],
      [15, 0],
      [0, 1],
      [2, 1],
      [5, 1],
      [9, 1],
      [13, 1],
      [15, 2],
      [0, 3],
      [2, 3],
      [3, 3],
      [1, 4],
      [2, 5],
      [0, 6],
      [15, 6],
    ])
      this.plot({ x, y }).timber = "Tree";
    this.plot({ x: 4, y: 4 }).rawStone = 2;
    this.plot({ x: 5, y: 2 }).rawStone = 4;
    plantEdges(this);
    // A repeatable scatter, shared by fresh games and the unexplored woods in older saves.
    let seed = 173;
    for (const tile of forestTiles) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const roll = seed / 2 ** 32;
      const plot = this.plot(tile);
      if (roll < 0.12) plot.timber = "Tree";
      else if (roll < 0.25) plot.stock.logs = 1;
      else if (roll < 0.45) plot.stock.stone = 1 + (seed % 3);
    }
  }
  plot(p: Point) {
    return this.plots[plotIndex(p)];
  }
  get pace() {
    return stepMinutes(this.load);
  }
  walk(p: Point) {
    if (!land(p)) return false;
    const cost = distance(this.position, p) * this.pace;
    if (cost > this.daylight) return false;
    this.daylight -= cost;
    this.position = { ...p };
    return true;
  }
  /** Called after each committed job, for effects that must not touch the game. */
  onLabour?: (labour: Labour) => void;
  private stockTotals() {
    const totals = { ...this.load };
    for (const plot of this.plots)
      for (const material of materials) totals[material] += plot.stock[material];
    return totals;
  }
  commit(job: Job) {
    if (job.enabled === false || job.minutes > this.daylight) return;
    const before = this.onLabour && this.stockTotals();
    const carried = { ...this.load };
    this.daylight -= job.minutes;
    job.run();
    this.message = job.label;
    if (!before || !this.onLabour) return;
    const after = this.stockTotals();
    this.onLabour({
      kind: job.kind,
      stage: job.stage,
      finished: job.finishes,
      tile: { ...this.position },
      minutes: job.minutes,
      gains: materials
        .map((material): [Material, number] => [material, after[material] - before[material]])
        .filter(([, n]) => n > 0),
      ...(job.kind === "set-down" && {
        setDown: materials.filter((material) => this.load[material] < carried[material]),
      }),
    });
  }
  walkJob(p: Point): Job {
    return {
      label: "Walk here",
      destination: p,
      kind: "walk",
      minutes: distance(this.position, p) * this.pace,
      run: () => {
        this.position = { ...p };
      },
    };
  }
  /** Why the load cannot be set down at `p`, if it cannot. */
  setDownBlock(p: Point = this.position): string | undefined {
    const site = this.plot(p).site;
    if (
      this.cabins.some((cabin) => !cabin.complete && cabin.contains(p)) ||
      (site && site.kind !== "Garden" && !site.complete)
    )
      return "Nothing can be set down on a building under construction";
    const holds = site && siteHolds[site.kind];
    if (holds && materials.some((material) => this.load[material] && !holds.includes(material)))
      return `Only ${holds.map(holdName).join(" or ")} can be set down at the ${site.kind.toLowerCase()}`;
  }
  setDownJob(): Job | undefined {
    const game = this;
    const carried = materials.filter((material) => this.load[material] > 0);
    if (!carried.length) return;
    const names = carried.map((m) =>
      m === "logs" && this.load.logs === 1 ? "log" : materialName(m),
    );
    return {
      label: `Set down ${names.join(" and ")}`,
      paceAfter: minutes.emptyStep,
      kind: "set-down",
      // commit checks this again before spending daylight, even if a control kept the job.
      get enabled() {
        return quantity(game.load) > 0 && !game.setDownBlock();
      },
      get reason() {
        return game.setDownBlock() ?? "Nothing to set down";
      },
      minutes: minutes.transfer,
      run: () => {
        const tile = this.plot(this.position);
        for (const material of materials) tile.stock[material] += this.load[material];
        this.load = freshStock();
      },
    };
  }
  jobs(workDaylight: number): Job[] {
    const p = this.selected,
      tile = this.plot(p),
      here = distance(this.position, p) === 0;
    if (!here) return [this.walkJob(p)];
    const jobs: Job[] = [];
    jobs.push(...timberJobs(tile, workDaylight));
    const quarry = pickaxeJob(tile);
    if (quarry) jobs.push(quarry);
    const gather = gatherStoneJob(tile);
    if (gather) jobs.push(gather);
    for (const material of materials)
      if (tile.stock[material]) jobs.push(pickup(this.load, tile.stock, material));
    const unload = this.setDownJob();
    if (unload) jobs.push(unload);
    const plan = this.cabins.find((cabin) => cabin.contains(this.position));
    if (plan) jobs.push(...plan.jobs(this.load, workDaylight, siteCleared(this, plan)));
    if (plan?.complete) jobs.push(...plan.hearth.tending(this.load, this.cabinStacks(plan), 1));
    jobs.push(...tentJobs(this));
    jobs.push(...splitJobs(this.load, tile.stock));
    return jobs;
  }
}
