import type { Cabin } from "./cabin";
import type { Homestead, Job, Plot, Point } from "./world";

// The woodlot and the gravel bar: timber and stone beyond the clearing's own trees and rocks.

/**
 * The woodlot: open tiles along the clearing's north, west and east edges where the forest's
 * younger trees stand. They are ordinary trees, felled and cleared like the clearing's own, and
 * with them every edge tile but the road at U11 starts wooded. F6–U6 runs along the forest edge.
 */
export const woodlot: readonly Point[] = [
  { x: 2, y: 0 },
  { x: 5, y: 0 },
  { x: 6, y: 0 },
  { x: 8, y: 0 },
  { x: 9, y: 0 },
  { x: 10, y: 0 },
  { x: 11, y: 0 },
  { x: 13, y: 0 },
  { x: 1, y: 1 },
  { x: 14, y: 1 },
  { x: 0, y: 2 },
  { x: 15, y: 1 },
  { x: 0, y: 4 },
  { x: 15, y: 3 },
  { x: 0, y: 5 },
  { x: 15, y: 4 },
];

/** The gravel bar: stream-bank tiles Q12–T12, each with loose stone washed up by the river. */
export const gravelBar: readonly Point[] = [
  { x: 11, y: 6 },
  { x: 12, y: 6 },
  { x: 13, y: 6 },
  { x: 14, y: 6 },
];
/** Loose stone on each gravel-bar tile, and the minutes it takes to gather one fit to build with. */
export const gravel = { stone: 4, minutes: 40 };

/** Grow the woodlot and wash up the gravel bar on a fresh clearing. */
export function plantEdges(game: Homestead) {
  for (const p of woodlot) game.plot(p).timber = "Tree";
  for (const p of gravelBar) game.plot(p).looseStone = gravel.stone;
}

/**
 * Saves made before the woodlot have neither it nor the gravel bar. Give them both, untouched,
 * wherever the save left the ground open: not under a building, blueprint, storage area or pile.
 */
export function plantEdgesInOldSave(game: Homestead) {
  const open = (p: Point) => {
    const plot = game.plot(p);
    return (
      !plot.site &&
      !game.cabins.some((cabin) => cabin.contains(p)) &&
      !(game.storage && game.storage.x === p.x && game.storage.y === p.y)
    );
  };
  for (const p of woodlot) {
    const plot = game.plot(p);
    if (open(p) && !plot.timber && !plot.rawStone && !Object.values(plot.stock).some(Boolean))
      plot.timber = "Tree";
  }
  for (const p of gravelBar)
    if (open(p) && game.plot(p).looseStone === undefined) game.plot(p).looseStone = gravel.stone;
}

/**
 * Saves made before the gravel bar blocked building may hold a cabin begun over its stone. Its
 * sills already stand there, so the stone under a cabin with work begun is moved to a pile on
 * the open tile `pileFor` names, where it can still be picked up. A blueprint not yet begun keeps
 * its stone, which its clearing order gathers.
 */
export function moveGravelFromUnderCabins(
  game: Homestead,
  pileFor: (cabin: Cabin) => Point | undefined,
) {
  for (const cabin of game.cabins) {
    if (!cabin.stage && !cabin.worked) continue;
    let moved = 0;
    for (const p of gravelBar) {
      if (!cabin.contains(p)) continue;
      moved += game.plot(p).looseStone ?? 0;
      game.plot(p).looseStone = 0;
    }
    const pile = moved ? pileFor(cabin) : undefined;
    if (pile) game.plot(pile).stock.stone = (game.plot(pile).stock.stone ?? 0) + moved;
  }
}

/** Gather one loose stone from the gravel bar onto the tile. The bar runs out. */
export function gatherStoneJob(plot: Plot): Job | undefined {
  const left = plot.looseStone;
  if (!left) return;
  return {
    label: `Gather river stone · 1 of ${left}`,
    minutes: gravel.minutes,
    run: () => {
      plot.stock.stone += 1;
      plot.looseStone = left - 1;
    },
  };
}
