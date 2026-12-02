import {
  Cabin,
  cabinSize,
  cabinStageCount,
  facings,
  fixedObstruction,
  footprintTiles,
  nearestStorage,
  recipe,
  recipeFor,
  type Facing,
} from "./cabin";
import { restoreRules, savedRules } from "./rules";
import { type Growing, autumnGrowing, springGrowing } from "./garden";
import { plans, sitePlan } from "./outbuilding";
import { BuildStage, ClearArea, Haul, TimberWork, type WorkOrder } from "./haul";
import { type Almanac, daylightOn, harvestAlmanac } from "./calendar";
import { Hearth } from "./night";
import { Spring, springDays } from "./spring";
import { gravel, moveGravelFromUnderCabins, plantEdgesInOldSave } from "./woodlot";
import {
  CAPACITY,
  pailDrinks,
  freshStock,
  Homestead,
  land,
  quantity,
  distance,
  timberTask,
  type Point,
  type Plot,
  type Stock,
} from "./world";

import { clearingPlotCount, plotTiles } from "./map-grid";

export const saveKey = "the-cabin.first-harvest";

type WorkRecord = { cabin: number; stage: number } | { tile: Point; timber: "Felled" | "Stump" };

function workRecord(game: Homestead, haul?: WorkOrder): WorkRecord | undefined {
  if (haul instanceof BuildStage && !haul.finished)
    return { cabin: game.cabins.indexOf(haul.cabin), stage: haul.stage };
  if (haul instanceof TimberWork && !haul.finished) return { tile: haul.site, timber: haul.timber };
}

function restoreWork(game: Homestead, record: WorkRecord) {
  if ("cabin" in record) {
    const cabin = game.cabins[record.cabin];
    if (!Number.isInteger(record.cabin) || !cabin || cabin.complete || cabin.stage !== record.stage)
      throw Error("Invalid work order");
    return new BuildStage(cabin);
  }
  if (
    !record.tile ||
    !validPosition(record.tile) ||
    (record.timber !== "Felled" && record.timber !== "Stump") ||
    game.plot(record.tile).timber !== record.timber
  )
    throw Error("Invalid work order");
  return new TimberWork({ x: record.tile.x, y: record.tile.y }, record.timber);
}

export function snapshot(game: Homestead, spring: Spring, haul?: WorkOrder) {
  return {
    version: 2,
    spring: { day: spring.day, seeds: spring.seeds },
    // The recipe new buildings follow. Saves without it were made under the quick rules.
    rules: savedRules(game.rules),
    position: game.position,
    selected: game.selected,
    daylight: game.daylight,
    // Daylight counts to the date's sunset. Saves without this mark counted fixed-length days.
    clock: "sunset" as "sunset" | undefined,
    storage: game.storage,
    // The plots hold the woodlot and gravel bar. Saves without this mark predate them.
    woodlot: true as true | undefined,
    clearing: haul instanceof ClearArea && !haul.finished ? haul.origin : undefined,
    clearingFacing: haul instanceof ClearArea && !haul.finished ? haul.facing : undefined,
    plots: game.plots,
    load: game.load,
    cabins: game.cabins.map(({ origin, facing, rules, delivered, stage, worked, hearth }) => ({
      origin,
      facing,
      // A cabin saved without rules was begun under the quick rules, and stays quick.
      rules: savedRules(rules),
      delivered,
      stage,
      // Minutes worked on the next stage. Saves made before resumable work have none.
      progress: worked as number | undefined,
      hearth,
    })),
    // The pitched tent and its campfire. Saves without them have the tent in the pack.
    tent: game.tent.pitched
      ? {
          pitched: game.tent.pitched,
          campfire: game.tent.campfire as { fuel: number; lit: boolean } | undefined,
        }
      : undefined,
    // A work order in progress: a cabin's next stage, or timber work on a tile. Saves made
    // before work orders have none.
    work: workRecord(game, haul),
    haul:
      haul instanceof Haul && !haul.finished
        ? {
            source: haul.source,
            cabin: game.cabins.indexOf(haul.cabin),
            material: haul.material,
          }
        : null,
  };
}

export function saveSpring(game: Homestead, spring: Spring, haul?: WorkOrder) {
  localStorage.setItem(saveKey, JSON.stringify(snapshot(game, spring, haul)));
}

function count(value: number, max = Number.MAX_SAFE_INTEGER) {
  return Number.isSafeInteger(value) && value >= 0 && value <= max;
}

// Saves made before cabins could turn have no facing. Their cabins face south.
function restoreFacing(value: unknown): Facing {
  if (value === undefined) return "south";
  const facing = facings.find((f) => f === value);
  if (!facing) throw Error("Invalid facing");
  return facing;
}

function validPosition(p: Point) {
  return Number.isInteger(p.x) && Number.isInteger(p.y) && land(p);
}

function restoreStock(record: Stock) {
  const stock = { ...freshStock(), ...record };
  if (!record || !Object.values(stock).every((n) => count(n))) throw Error("Invalid stock");
  return stock;
}

function restorePlot(plot: Plot, growing: Growing): Plot {
  const { site, timber } = plot;
  if (plot.rawStone !== undefined && !count(plot.rawStone)) throw Error("Invalid rock deposit");
  if (plot.looseStone !== undefined && !count(plot.looseStone, gravel.stone))
    throw Error("Invalid gravel");
  if (timber !== null && timber !== "Tree" && timber !== "Felled" && timber !== "Stump")
    throw Error("Invalid timber");
  // Timber work under way must fall short of its task. Saves before resumable timber have none.
  if (plot.worked !== undefined) {
    const task = timberTask(plot);
    if (!task || !count(plot.worked, task.total - 1) || !plot.worked) throw Error("Invalid timber");
  }
  if (site?.kind === "Garden") {
    const c = site.crop;
    if (
      c &&
      (!Object.hasOwn(growing.crops, c.variety) ||
        !count(c.days, growing.crops[c.variety].days) ||
        typeof c.watered !== "boolean" ||
        // Only a weekly-tended bed keeps its moisture, and every such bed does.
        (growing.moistDays ? !count(c.moist ?? -1, growing.moistDays) : c.moist !== undefined))
    )
      throw Error("Invalid crop");
  } else if (site) {
    if (
      !Object.hasOwn(plans, site.kind) ||
      (site.rules !== undefined && site.rules !== "realistic") ||
      !count(site.delivered, sitePlan(site).amount) ||
      // Only realistic sites keep partial work, and it falls short of the whole.
      (site.worked !== undefined &&
        (!site.rules || !site.worked || !count(site.worked, sitePlan(site).minutes - 1))) ||
      typeof site.complete !== "boolean" ||
      (site.kind !== "Well" && !count(site.stored)) ||
      (site.kind === "Pantry" && site.water !== undefined && !count(site.water))
    )
      throw Error("Invalid building");
  }
  return { ...plot, stock: restoreStock(plot.stock) };
}

function restoreTent(game: Homestead, record: ReturnType<typeof snapshot>["tent"]) {
  if (record === undefined || record === null) return;
  const { pitched, campfire } = record;
  // Loads may be set down beside the tent after it goes up, so only fixed things block it.
  if (
    !pitched ||
    !validPosition(pitched) ||
    fixedObstruction(game, pitched) ||
    game.plot(pitched).timber ||
    game.plot(pitched).rawStone
  )
    throw Error("Invalid tent");
  game.tent.pitched = { x: pitched.x, y: pitched.y };
  if (campfire === undefined || campfire === null) return;
  if (
    !count(campfire.fuel) ||
    typeof campfire.lit !== "boolean" ||
    (campfire.lit && !campfire.fuel)
  )
    throw Error("Invalid campfire");
  game.tent.campfire = Object.assign(new Hearth(), { fuel: campfire.fuel, lit: campfire.lit });
}

export function resumeSpring(encoded: string) {
  return restoreSpring(JSON.parse(encoded));
}

/** Daylight left on the restored day. Saves from fixed-length days keep their share of the day. */
function restoreDaylight(data: ReturnType<typeof snapshot>, almanac: Almanac) {
  if (data.clock !== undefined && data.clock !== "sunset") throw Error("Invalid clock");
  const length = daylightOn(almanac, data.spring.day);
  const saved = data.clock ? length : almanac.legacyMinutes(data.spring.day);
  if (!count(data.daylight, saved)) throw Error("Invalid daylight");
  return Math.round((data.daylight * length) / saved);
}

export function restoreSpring(
  data: ReturnType<typeof snapshot>,
  lastDay = springDays,
  almanac: Almanac = harvestAlmanac,
  growing: Growing = springGrowing,
) {
  if (data.version !== 1 && data.version !== 2) throw Error("Unsupported save version");
  if (data.woodlot !== undefined && data.woodlot !== true) throw Error("Invalid woodlot");
  if (
    !Array.isArray(data.plots) ||
    (data.plots.length !== clearingPlotCount && data.plots.length !== plotTiles.length) ||
    !validPosition(data.position) ||
    !validPosition(data.selected) ||
    !count(data.spring.day, lastDay + 1) ||
    data.spring.day < 1 ||
    !count(data.spring.seeds.turnip) ||
    !count(data.spring.seeds.squash)
  )
    throw Error("Invalid spring day");
  const game = new Homestead();
  const spring = new Spring(lastDay);
  spring.day = data.spring.day;
  spring.seeds = data.spring.seeds;
  spring.growing = growing;
  game.rules = restoreRules(data.rules);
  game.position = data.position;
  game.selected = data.selected;
  game.daylight = restoreDaylight(data, almanac);
  // Overlay only saved plots. A clearing-only save inherits the untouched forest around it.
  for (const [i, plot] of data.plots.entries()) game.plots[i] = restorePlot(plot, growing);
  game.load = restoreStock(data.load);
  // Pre-container saves used the same water for crops and rations. Preserve drawn
  // loads as garden water and First winter ground stores as drinking water.
  if (!Object.hasOwn(data.load, "wateringCan")) {
    game.load.wateringCan = game.load.water;
    game.load.water = 0;
    if (growing !== autumnGrowing) {
      for (const plot of game.plots) {
        plot.stock.wateringCan = plot.stock.water;
        plot.stock.water = 0;
      }
    }
  }
  if (quantity(game.load) > (game.load.water === quantity(game.load) ? pailDrinks : CAPACITY))
    throw Error("Invalid carried load");
  game.cabins = data.cabins.map((record) => {
    const facing = restoreFacing(record.facing);
    const rules = restoreRules(record.rules);
    const size = cabinSize(facing);
    if (
      !validPosition(record.origin) ||
      !land({
        x: record.origin.x + size.width - 1,
        y: record.origin.y + size.height - 1,
      }) ||
      !count(record.delivered.logs, recipeFor(rules).logs) ||
      !count(record.delivered.stone, recipeFor(rules).stone) ||
      !count(record.stage, data.version === 1 ? 3 : cabinStageCount) ||
      !count(record.hearth.fuel) ||
      typeof record.hearth.lit !== "boolean"
    )
      throw Error("Invalid cabin");
    const cabin = new Cabin(record.origin, facing, rules);
    cabin.delivered = record.delivered;
    // Released v1 saves numbered the finished roof and hearth as stage three.
    cabin.stage = data.version === 1 && record.stage === 3 ? cabinStageCount : record.stage;
    // Partial work must fall short of its stage, so a finished cabin has none.
    const worked = record.progress ?? 0;
    if (!count(worked, (cabin.nextStage?.minutes ?? 1) - 1)) throw Error("Invalid cabin");
    cabin.worked = worked;
    Object.assign(cabin.hearth, record.hearth);
    return cabin;
  });
  if (data.storage !== undefined) {
    if (
      !validPosition(data.storage) ||
      fixedObstruction(game, data.storage) ||
      game.plot(data.storage).timber
    )
      throw Error("Invalid storage area");
    game.storage = data.storage;
  }
  if (!data.woodlot) plantEdgesInOldSave(game);
  moveGravelFromUnderCabins(game, (cabin) => nearestStorage(game, cabin.origin, cabin.size));
  restoreTent(game, data.tent);
  let haul: WorkOrder | undefined;
  if (data.work !== undefined && data.work !== null) {
    if (data.clearing !== undefined || data.haul) throw Error("Invalid work order");
    haul = restoreWork(game, data.work);
    haul.paused = true;
  } else if (data.clearing !== undefined) {
    const site = data.clearing;
    const facing = restoreFacing(data.clearingFacing);
    // A clearing may run on a blueprint reserved over the same footprint.
    const own = validPosition(site)
      ? game.cabins.find(
          (cabin) => !cabin.stage && !distance(cabin.origin, site) && cabin.facing === facing,
        )
      : undefined;
    if (
      !game.storage ||
      data.haul ||
      !validPosition(site) ||
      footprintTiles(site, cabinSize(facing)).some((tile) => fixedObstruction(game, tile, own))
    )
      throw Error("Invalid clearing order");
    haul = new ClearArea(data.clearing, game.storage, facing);
    game.preview = { ...data.clearing };
    game.planFacing = facing;
    haul.paused = true;
  } else if (data.haul) {
    if (
      !validPosition(data.haul.source) ||
      !game.cabins[data.haul.cabin] ||
      !Object.hasOwn(recipe, data.haul.material)
    )
      throw Error("Invalid haul");
    haul = new Haul(data.haul.source, game.cabins[data.haul.cabin], data.haul.material);
    haul.paused = true;
  }
  game.message = "Spring day resumed.";
  return { game, spring, haul };
}
