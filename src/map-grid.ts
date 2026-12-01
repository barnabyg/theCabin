export interface Point {
  x: number;
  y: number;
}

export const COLS = 16,
  ROWS = 9,
  LAND_ROWS = 7;
export const forestDepth = 5;
export const clearing = (p: Point) => p.x >= 0 && p.x < COLS && p.y >= 0 && p.y < LAND_ROWS;
export const land = (p: Point) =>
  p.x >= -forestDepth && p.x < COLS + forestDepth && p.y >= -forestDepth && p.y < LAND_ROWS;

// Keep the released clearing (including its two river rows) first in the save.
export const clearingPlotCount = COLS * ROWS;
export const plotTiles: Point[] = Array.from({ length: clearingPlotCount }, (_, i) => ({
  x: i % COLS,
  y: Math.floor(i / COLS),
}));
export const forestTiles: Point[] = [];
for (let y = -forestDepth; y < LAND_ROWS; y++)
  for (let x = -forestDepth; x < COLS + forestDepth; x++) {
    if (!clearing({ x, y })) forestTiles.push({ x, y });
  }
plotTiles.push(...forestTiles);
const indices = new Map(plotTiles.map((p, i) => [`${p.x},${p.y}`, i]));
export function plotIndex(p: Point) {
  const index = indices.get(`${p.x},${p.y}`);
  if (index === undefined) throw Error("Tile outside map");
  return index;
}

export function coordinate(p: Point) {
  const forest = land(p) && !clearing(p);
  const offset = forest ? forestDepth : 0;
  return (forest ? "Forest " : "") + String.fromCharCode(65 + p.x + offset) + (p.y + offset + 1);
}
