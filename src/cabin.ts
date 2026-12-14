import {
  minutes,
  stepMinutes,
  coordinate,
  distance,
  land,
  COLS,
  LAND_ROWS,
  timberName,
  type BuildStage,
  type Homestead,
  type Job,
  type Stock,
  type Point,
} from "./world";
import { forestDepth, plotTiles } from "./map-grid";
import { Hearth } from "./night";
import { hoursDone, workJobs } from "./work";
import { scaledMinutes, type Rules } from "./rules";
const shortfall = (n: number, one: string, many: string) =>
  n > 0 ? `${n} more ${n === 1 ? one : many}` : "";
// The default cabin faces south, three tiles wide and two deep.
export const footprint = { width: 3, height: 2 };
export const singleTile = { width: 1, height: 1 };
/** The side a cabin's door faces. An east-facing cabin is the 2 × 3 rotation. */
export type Facing = "south" | "east";
export const facings: readonly Facing[] = ["south", "east"];
export function cabinSize(facing: Facing = "south") {
  return facing === "south" ? footprint : { width: footprint.height, height: footprint.width };
}
export function planSize(kind: Homestead["planKind"], facing: Facing = "south") {
  return kind === "Cabin" ? cabinSize(facing) : singleTile;
}
// The doorway tile, relative to the origin: the middle of the side the door faces.
export function doorwayOffset(kind: Homestead["planKind"], facing: Facing = "south"): Point {
  const { width, height } = planSize(kind, facing);
  return kind === "Cabin" && facing === "east"
    ? { x: width - 1, y: Math.floor((height - 1) / 2) }
    : { x: Math.floor((width - 1) / 2), y: height - 1 };
}
// The pointer holds the middle of a plan's front row, where its door faces.
// Clamp the origin so the whole footprint stays on buildable land.
export function placementOrigin(
  kind: Homestead["planKind"],
  pointer: Point,
  facing: Facing = "south",
): Point {
  const { width, height } = planSize(kind, facing);
  const door = doorwayOffset(kind, facing);
  const clamp = (value: number, size: number, limit: number) =>
    Math.min(Math.max(-forestDepth, value), limit - size);
  return {
    x: clamp(pointer.x - door.x, width, COLS + forestDepth),
    y: clamp(pointer.y - door.y, height, LAND_ROWS),
  };
}
export function withinFootprint(origin: Point, p: Point, size = footprint) {
  return (
    p.x >= origin.x &&
    p.x < origin.x + size.width &&
    p.y >= origin.y &&
    p.y < origin.y + size.height
  );
}
/** A cabin stage. Materials are cumulative: what the cabin needs delivered once it is done. */
export interface Stage {
  label: string;
  progress: string;
  minutes: number;
  logs: number;
  stone: number;
  instruction: string;
}
// The quick recipe: the shorter build used in construction tests.
const quickStages: readonly Stage[] = [
  {
    label: "Set footings and sills",
    progress: "Sills set",
    minutes: 10,
    logs: 1,
    stone: 1,
    instruction:
      "Level the ground with the spade, bed the stones and fit the timber base and rough floor.",
  },
  {
    label: "Raise wall posts",
    progress: "Wall posts raised",
    minutes: 12,
    logs: 3,
    stone: 1,
    instruction:
      "Hew the timbers, seat the uprights in the sills and tie their tops together. Leave openings for the door and window.",
  },
  {
    label: "Frame and shingle roof",
    progress: "Roof shingled",
    minutes: 10,
    logs: 4,
    stone: 1,
    instruction: "Raise the rafters, then cover them with overlapping rows of split wood shingles.",
  },
  {
    label: "Daub joints and fit door",
    progress: "Walls sealed",
    minutes: 5,
    logs: 4,
    stone: 1,
    instruction:
      "Pack local clay and grass between the posts, finish the floor and hang the plank door.",
  },
  {
    label: "Build hearth and chimney",
    progress: "Stone hearth ready",
    minutes: 8,
    logs: 4,
    stone: 2,
    instruction:
      "Bed the hearthstones and finish the chimney through the roof before lighting a fire.",
  },
];
/** What each cabin stage sounds like, in stage order. */
const cabinParts: readonly BuildStage[] = ["footings", "walls", "roof", "daub", "hearth"];
// The realistic recipe: the research note's five post-on-sill stages (full labour minutes and
// cumulative materials), with minutes scaled by `realisticScale`. About 267 h, 40 logs, 20 stone.
const researched = [
  { minutes: 2400, logs: 4, stone: 6 },
  { minutes: 5400, logs: 16, stone: 6 },
  { minutes: 9900, logs: 30, stone: 6 },
  { minutes: 8100, logs: 40, stone: 6 },
  { minutes: 3300, logs: 40, stone: 20 },
];
const realisticStages: readonly Stage[] = quickStages.map((stage, i) => ({
  ...stage,
  ...researched[i],
  minutes: scaledMinutes(researched[i].minutes),
}));
/** The stages a cabin built under these rules goes through. */
export function cabinStages(rules: Rules = "quick") {
  return rules === "realistic" ? realisticStages : quickStages;
}
export const cabinStageCount = quickStages.length;
/** Everything a finished cabin needs delivered under these rules. */
export function recipeFor(rules: Rules = "quick") {
  const last = cabinStages(rules)[cabinStageCount - 1];
  return { logs: last.logs, stone: last.stone };
}
/** Minutes of work a whole cabin takes under these rules. */
export const cabinMinutes = (rules: Rules = "quick") =>
  cabinStages(rules).reduce((sum, stage) => sum + stage.minutes, 0);
/** Materials for the quick recipe. */
export const recipe = recipeFor("quick");
export type BuildingMaterial = keyof typeof recipe;
export const buildingMaterials = ["logs", "stone"] as const;
export class Cabin {
  hearth = new Hearth();
  delivered = { logs: 0, stone: 0 };
  stage = 0;
  /** Minutes already worked on the next stage. */
  worked = 0;
  get complete() {
    return this.stage === this.stages.length;
  }
  get walled() {
    return this.stage >= 2;
  }
  get roofed() {
    return this.stage >= 3;
  }
  get sealed() {
    return this.stage >= 4;
  }
  get progress() {
    return this.stages[this.stage - 1]?.progress ?? "Blueprint";
  }
  remaining(material: BuildingMaterial) {
    return this.recipe[material] - this.delivered[material];
  }
  get nextStage() {
    return this.stages[this.stage];
  }
  /** Delivered materials not yet built into a stage. Stage needs are cumulative. */
  unused(material: BuildingMaterial) {
    return Math.max(0, this.delivered[material] - (this.stages[this.stage - 1]?.[material] ?? 0));
  }
  /** What the next stage still needs, counting only its own share of the materials. */
  stageNeeds(material: BuildingMaterial) {
    const next = this.nextStage;
    if (!next) return { have: 0, need: 0 };
    const need = next[material] - (this.stages[this.stage - 1]?.[material] ?? 0);
    return { have: Math.min(need, this.unused(material)), need };
  }
  /** Whether the next stage has all its materials delivered. */
  get stageSupplied() {
    const next = this.nextStage;
    return !!next && this.delivered.logs >= next.logs && this.delivered.stone >= next.stone;
  }
  /** The next stage's hours done against hours needed, such as "0:04/0:12 h". */
  get stageWork() {
    const next = this.nextStage;
    return next ? hoursDone(this.worked, next.minutes) : "";
  }
  /** Work on the next stage, an hour at a time or until dusk. Minutes done stay in `worked`. */
  buildJobs(daylight: number): Job[] {
    const next = this.nextStage;
    if (!next) return [];
    return workJobs(
      this,
      {
        kind: "build",
        stage: cabinParts[this.stage],
        label: next.label,
        total: next.minutes,
        enabled: this.stageSupplied,
        reason: `Deliver ${shortfall(next.logs - this.delivered.logs, "log", "logs")}${next.logs > this.delivered.logs && next.stone > this.delivered.stone ? " and " : ""}${shortfall(next.stone - this.delivered.stone, "stone", "stone")} first`,
        complete: () => {
          this.stage++;
        },
      },
      daylight,
    );
  }
  delivery(load: Stock): Job | undefined {
    if (!buildingMaterials.some((material) => load[material] > 0 && this.remaining(material) > 0))
      return;
    return {
      label: "Deliver materials",
      paceAfter: stepMinutes({
        ...load,
        logs: Math.max(0, load.logs - this.remaining("logs")),
        stone: Math.max(0, load.stone - this.remaining("stone")),
      }),
      kind: "set-down",
      minutes: minutes.transfer,
      run: () => {
        for (const material of buildingMaterials) {
          const amount = Math.min(load[material], this.remaining(material));
          load[material] -= amount;
          this.delivered[material] += amount;
        }
      },
    };
  }
  // Stages wait until the footprint is clear. Deliveries can arrive earlier.
  jobs(load: Stock, daylight: number, cleared = true): Job[] {
    const delivery = this.delivery(load);
    return [...(delivery ? [delivery] : []), ...(cleared ? this.buildJobs(daylight) : [])];
  }
  constructor(
    readonly origin: Point,
    readonly facing: Facing = "south",
    /** The recipe this cabin is built to. A cabin keeps its rules for life. */
    readonly rules: Rules = "quick",
  ) {}
  get stages() {
    return cabinStages(this.rules);
  }
  get recipe() {
    return recipeFor(this.rules);
  }
  get size() {
    return cabinSize(this.facing);
  }
  contains(p: Point) {
    return withinFootprint(this.origin, p, this.size);
  }
  // Materials are delivered to the rear corner left of the door, seen from outside.
  get deliverySpot(): Point {
    const { x, y } = this.origin;
    return this.facing === "south" ? this.origin : { x, y: y + this.size.height - 1 };
  }
}
export function footprintTiles(origin: Point, size = footprint) {
  const tiles: Point[] = [];
  for (let y = origin.y; y < origin.y + size.height; y++)
    for (let x = origin.x; x < origin.x + size.width; x++) tiles.push({ x, y });
  return tiles;
}
// `own` is a blueprint whose own footprint should not count against itself.
export function fixedObstruction(game: Homestead, tile: Point, own?: Cabin) {
  if (!land(tile)) return "Outside buildable land";
  if (game.cabins.some((cabin) => cabin !== own && cabin.contains(tile)))
    return "Reserved blueprint";
  if (game.storage && distance(game.storage, tile) === 0) return "Storage area";
  if (game.tent.contains(tile)) return "Tent";
  return game.plot(tile).site?.kind;
}
export function obstructions(game: Homestead, origin: Point, size = footprint, own?: Cabin) {
  const blocked: string[] = [];
  for (const tile of footprintTiles(origin, size)) {
    const reason = obstructionAt(game, tile, own);
    if (reason) blocked.push(`${coordinate(tile)} · ${reason}`);
  }
  return blocked;
}

/**
 * What blocks a footprint, without tile names, as "Blocked · 2 × Tree, Raw rock", or "" when
 * it is clear. `blocked` comes from `obstructions`, as "I9 · Tree".
 */
export function blockedSummary(blocked: string[]) {
  if (!blocked.length) return "";
  const counts = new Map<string, number>();
  for (const entry of blocked) {
    const reason = entry.slice(entry.indexOf(" · ") + 3);
    counts.set(reason, (counts.get(reason) ?? 0) + 1);
  }
  const parts = [...counts].map(([reason, n]) => (n > 1 ? `${n} × ${reason}` : reason));
  return `Blocked · ${parts.join(", ")}`;
}

export function obstructionAt(game: Homestead, tile: Point, own?: Cabin) {
  const fixed = fixedObstruction(game, tile, own);
  if (fixed) return fixed;
  const { timber, rawStone, looseStone, stock } = game.plot(tile);
  return (
    (timber && timberName(timber)) ??
    (rawStone ? "Raw rock" : looseStone ? "Gravel bar" : stock.stone ? "Loose stone" : null)
  );
}

// Trees, felled trees, stumps, raw rock, the gravel bar's stone and loose materials can be
// cleared. Other obstructions cannot.
export function clearable(game: Homestead, origin: Point, size = footprint, own?: Cabin) {
  const tiles = footprintTiles(origin, size);
  return (
    !tiles.some((tile) => fixedObstruction(game, tile, own)) &&
    tiles.some((tile) => obstructionAt(game, tile, own) || game.plot(tile).stock.logs)
  );
}
// A blueprint can be built on once nothing is left standing or lying on its footprint.
export function siteCleared(game: Homestead, cabin: Cabin) {
  return !footprintTiles(cabin.origin, cabin.size).some((tile) => {
    const { timber, rawStone, looseStone, stock } = game.plot(tile);
    return timber || rawStone || looseStone || stock.logs || stock.stone;
  });
}
// Suggest the open land tile nearest the footprint for cleared materials.
export function nearestStorage(
  game: Homestead,
  origin: Point,
  size = footprint,
): Point | undefined {
  const tiles = footprintTiles(origin, size);
  let best: { tile: Point; score: number } | undefined;
  for (const tile of plotTiles) {
    if (!land(tile)) continue;
    if (withinFootprint(origin, tile, size) || obstructionAt(game, tile)) continue;
    const near = Math.min(...tiles.map((t) => distance(t, tile)));
    const score = near * 100 + distance(game.position, tile);
    if (!best || score < best.score) best = { tile, score };
  }
  return best?.tile;
}
