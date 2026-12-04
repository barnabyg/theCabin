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
  return Array.from({ length: Math.min(6, count) }, (_, j) => {
    const top = j >= 4;
    const across = top ? 0.155 : 0.09 + (j % 2) * 0.13;
    const along = 0.05 + Math.floor((top ? (j - 4) * 2 : j) / 2) * 0.18;
    return {
      x: alongX ? x + along - 0.16 : x + across,
      z: alongX ? z + across - 0.15 : z + along,
      height: top ? 0.1 : 0,
      length: 0.32,
      radius: 0.06,
    };
  });
}
