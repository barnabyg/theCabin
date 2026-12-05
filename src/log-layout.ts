/** Centres of the imported billets, stacked in rows of three, two and one. */
export function stackedLogs(x: number, z: number, count: number) {
  return Array.from({ length: Math.min(6, count) }, (_, i) => {
    const tier = i < 3 ? 0 : i < 5 ? 1 : 2;
    const column = i - [0, 3, 5][tier];
    return {
      x: x + 0.03 + 0.12 * (column + tier / 2),
      z: z + 0.17 + 0.013 * Math.sin(i * 11),
      height: 0.104 * tier,
      reverse: i % 2 === 1,
    };
  });
}

/** Base and direction of each log, shared by the visible pile and its ground contact. */
export function laidLogs(x: number, z: number, count: number, alongX: boolean) {
  // Reuse the imported stack spacing so adjacent stems touch without
  // overlapping end to end. The same layout drives ground contact.
  return stackedLogs(0, 0, count).map((log) => ({
    x: alongX ? x + log.z - 0.16 : x + log.x,
    z: alongX ? z + log.x - 0.15 : z + log.z - 0.16,
    height: log.height,
    length: 0.32,
    radius: 0.06,
  }));
}
