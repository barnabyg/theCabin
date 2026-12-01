import { plotTiles, clearing } from "./map-grid";
import type { Cabin } from "./cabin";
import {
  distance,
  land,
  longestFitting,
  pickup,
  pickaxeJob,
  room,
  timberJobs,
  type Homestead,
  type Job,
  type Point,
} from "./world";
import { gatherStoneJob } from "./woodlot";
import { clockHours, remainingWork } from "./work";

type CabinStep = { note: string; job?: Job };

export function nextCabinStep(game: Homestead, cabin: Cabin, workDaylight: number): CabinStep {
  const stage = cabin.nextStage;
  // Work an hour at a time, or what daylight allows when the hour no longer fits before dusk.
  const builds = cabin.buildJobs(workDaylight);
  const build = builds.find((job) => job.minutes <= workDaylight) ?? builds[0];
  if (!stage || !build) return { note: "Your cabin is built and the stone hearth is ready." };

  const site = cabin.contains(game.position) ? game.position : cabin.deliverySpot;
  const at = (target: Point, walkLabel: string, job: Job, note: string): CabinStep => ({
    note,
    job: distance(game.position, target) ? { ...game.walkJob(target), label: walkLabel } : job,
  });
  const returnLabel = "Walk to the cabin";
  if (build.enabled) {
    const note = cabin.worked
      ? `${stage.instruction} ${clockHours(remainingWork(cabin, stage.minutes))} h left on this stage.`
      : stage.instruction;
    return at(site, returnLabel, build, note);
  }

  const delivery = cabin.delivery(game.load);
  if (delivery)
    return at(site, returnLabel, delivery, "Deliver the building materials in your pack.");
  const material = cabin.delivered.logs < stage.logs ? "logs" : "stone";
  if (!room(game.load, material))
    return {
      note: "Set down your load here to make room for building materials.",
      job: game.setDownJob(),
    };

  const needed = stage[material] - cabin.delivered[material];
  const note = `Bring ${needed} more ${material === "logs" && needed === 1 ? "log" : material} to the cabin.`;
  const available = game.plots
    .map((plot, i) => ({ plot, tile: plotTiles[i] }))
    .filter(({ tile }) => land(tile))
    .sort((a, b) => distance(game.position, a.tile) - distance(game.position, b.tile));
  // Use sources in the settler's current area first, then head farther afield.
  const local = available.filter(({ tile }) => clearing(tile) === clearing(game.position));
  const sources = local.some(({ plot }) =>
    material === "logs"
      ? plot.stock.logs || plot.timber === "Tree" || plot.timber === "Felled"
      : plot.stock.stone || plot.looseStone || plot.rawStone,
  )
    ? local
    : available;
  const pile = sources.find(({ plot }) => plot.stock[material] > 0);
  if (pile)
    return at(
      pile.tile,
      `Walk to the ${material}`,
      pickup(game.load, pile.plot.stock, material),
      note,
    );
  // A felled tree is bucked before another is felled.
  const timber =
    material === "logs" &&
    (sources.find(({ plot }) => plot.timber === "Felled") ??
      sources.find(({ plot }) => plot.timber === "Tree"));
  if (timber) {
    const jobs = timberJobs(timber.plot, workDaylight);
    const work = longestFitting(jobs, workDaylight) ?? jobs[0];
    const walk = timber.plot.timber === "Tree" ? "Walk to the tree" : "Walk to the felled tree";
    if (work) return at(timber.tile, walk, work, note);
  }
  const rock = material === "stone" && sources.find(({ plot }) => plot.rawStone);
  if (rock) {
    const work = pickaxeJob(rock.plot);
    if (work) return at(rock.tile, "Walk to the rock", work, note);
  }
  const bar = material === "stone" && sources.find(({ plot }) => plot.looseStone);
  if (bar) {
    const gather = gatherStoneJob(bar.plot);
    if (gather) return at(bar.tile, "Walk to the gravel bar", gather, note);
  }
  return { note: `This stage needs ${material}. There is no more to gather on the map.` };
}
