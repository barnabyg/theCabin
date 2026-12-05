/** Three stems on the ground, two in their grooves and one on top.
 * Visible piles and ground contact use the same centres in either orientation. */
export function laidLogs(x: number, z: number, count: number, alongX: boolean) {
  return Array.from({ length: Math.min(6, count) }, (_, i) => {
    const tier = i < 3 ? 0 : i < 5 ? 1 : 2;
    const column = i - [0, 3, 5][tier];
    const across = 0.03 + 0.12 * (column + tier / 2);
    const along = 0.17 + 0.013 * Math.sin(i * 11);
    return {
      x: alongX ? x + along - 0.16 : x + across,
      z: alongX ? z + across - 0.15 : z + along - 0.16,
      height: 0.104 * tier,
      length: 0.32,
      radius: 0.06,
    };
  });
}
