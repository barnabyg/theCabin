import { plotTiles, type Point } from "./map-grid";
import { stepMinutes, type Homestead, type Job, type Stock } from "./world";

export const ordinaryNightFuel = 1;

export function fuelCoverage(pieces: number) {
  const nights = Math.floor(pieces / ordinaryNightFuel);
  return `${pieces} ${pieces === 1 ? "piece" : "pieces"} · ${nights} ordinary ${nights === 1 ? "night" : "nights"}`;
}

export const firewoodExposed = (game: Homestead, tile: Point) =>
  !game.cabins.some((cabin) => cabin.complete && cabin.contains(tile));

export function soakExposedFirewood(game: Homestead) {
  for (const [index, plot] of game.plots.entries()) {
    if (!plot.stock.firewood) continue;
    const tile = plotTiles[index];
    if (firewoodExposed(game, tile)) plot.stock.firewood--;
  }
}

/**
 * Splitting a 5–6 m log into stove lengths and splitting those takes about an hour and three
 * quarters, and gives firewood for three ordinary nights.
 */
export const piecesPerLog = 3 * ordinaryNightFuel;
export const minutesPerLog = 105;

export function splitJobs(load: Stock, ground: Stock): Job[] {
  if (!load.logs && !ground.logs) return [];
  return [1, 2].map((logs) => ({
    label: `Split ${logs} ${logs === 1 ? "log" : "logs"} → ${logs * piecesPerLog} firewood`,
    kind: "split" as const,
    paceAfter: stepMinutes({ ...load, logs: Math.max(0, load.logs - logs) }),
    rightClick: "never",
    minutes: logs * minutesPerLog,
    get enabled() {
      return load.logs + ground.logs >= logs;
    },
    reason: `Needs ${logs} logs`,
    run() {
      const fromPack = Math.min(load.logs, logs);
      load.logs -= fromPack;
      ground.logs -= logs - fromPack;
      ground.firewood += logs * piecesPerLog;
    },
  }));
}
