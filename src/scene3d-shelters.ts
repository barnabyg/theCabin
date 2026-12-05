import { Vector3 } from "three";
import { Mesh, type Vertex } from "./mesh";

const oak = 0x856344;
const iron = 0x48453f;
const hemp = 0xb29a68;

/** A narrow six-sided length of rope, pole or brace between two joints. */
function rod(m: Mesh, color: number, from: Vertex, to: Vertex, r: number) {
  const axis = new Vector3(...to).sub(new Vector3(...from)).normalize();
  const u = axis
    .clone()
    .cross(Math.abs(axis.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0))
    .normalize();
  const v = axis.clone().cross(u);
  const ring = (point: Vertex) =>
    Array.from({ length: 6 }, (_, i): Vertex => {
      const a = (i * Math.PI) / 3;
      return new Vector3(...point)
        .addScaledVector(u, r * Math.cos(a))
        .addScaledVector(v, r * Math.sin(a))
        .toArray();
    });
  const a = ring(from),
    b = ring(to);
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6;
    m.face(color, [a[i], a[j], b[j], b[i]]);
  }
  m.face(color, b);
  m.face(color, a.reverse());
}

/** Canvas hangs between end poles. Both slopes share the sagging ridge and pull taut at pegs. */
export function tent3d(x: number, z: number) {
  const m = new Mesh();
  const mid = z - 0.23;
  const cloth = (side: number, i: number, j: number): Vertex => {
    const t = i / 24,
      h = j / 6;
    const sag = 0.028 * Math.sin(Math.PI * t);
    const pleat = 0.009 * Math.sin(8 * Math.PI * t) * h;
    return [
      x - 0.31 + 0.62 * t,
      (0.44 - sag) * (1 - h) + 0.012 * h,
      mid + side * (0.205 * h - 0.022 * Math.sin(Math.PI * h) + pleat),
    ];
  };
  for (const side of [-1, 1]) {
    for (let i = 0; i < 24; i++)
      for (let j = 0; j < 6; j++) {
        const tone =
          j === 5
            ? 0xb3a380
            : i % 8 === 0
              ? 0xbfb090
              : [0xd7c9ab, 0xd1c1a1, 0xd8c8a8][Math.floor(i / 8)];
        const panel = [
          cloth(side, i, j),
          cloth(side, i + 1, j),
          cloth(side, i + 1, j + 1),
          cloth(side, i, j + 1),
        ];
        m.face(tone, side === 1 ? panel : panel.reverse());
      }
    for (const i of [0, 8, 16, 24]) {
      const foot = cloth(side, i, 6);
      const peg: Vertex = [foot[0], 0.033, mid + side * 0.248];
      m.round(oak, peg[0], peg[2], 0, 0.009, 0.011, 0.05, 6);
      rod(m, hemp, foot, peg, 0.004);
      if (i === 8 || i === 16)
        for (let j = 0; j < 6; j++)
          rod(m, 0xe3d5b9, cloth(side, i, j), cloth(side, i, j + 1), 0.002);
    }
    const end = x + side * 0.31;
    m.round(oak, end, mid, 0, 0.014, 0.011, 0.467);
    for (let i = 0; i < 3; i++) m.round(hemp, end, mid, 0.442 + i * 0.006, 0.016, 0.016, 0.005);
    m.round(oak, x + side * 0.456, mid, 0, 0.011, 0.013, 0.06);
    rod(m, hemp, [end, 0.454, mid], [x + side * 0.456, 0.046, mid], 0.004);
    for (let j = 0; j < 6; j++)
      m.face(0xb7a483, [cloth(side, 0, j), cloth(side, 0, j + 1), [x - 0.31, 0.01, mid]]);
    // Parted flaps gathered to either side of the dark, recessed sleeping space.
    const hem: Vertex = [x + 0.31, 0.012, mid + side * 0.115],
      tie: Vertex = [x + 0.325, 0.17, mid + side * 0.111];
    for (let j = 0; j < 6; j++) m.face(0xbca984, [cloth(side, 24, j), cloth(side, 24, j + 1), tie]);
    m.face(0xd2c29e, [cloth(side, 24, 0), tie, [x + 0.31, 0.235, mid]]);
    m.face(0xcabb99, [tie, cloth(side, 24, 6), hem]);
    rod(m, hemp, [x + 0.31, 0.16, mid + side * 0.092], [x + 0.305, 0.16, mid + side * 0.14], 0.007);
  }
  m.face(0x392f24, [
    [x + 0.295, 0.012, mid - 0.19],
    [x + 0.295, 0.012, mid + 0.19],
    [x + 0.295, 0.425, mid],
  ]);
  m.box(0x826549, x - 0.3, mid - 0.17, 0, 0.61, 0.34, 0.012);
  return m;
}

/** Split boards run down the single pitch so rain drains behind the stack. */
export function rack(m: Mesh, x: number, z: number, progress: number) {
  for (let i = 0; i < 8; i++)
    m.box(i % 2 ? oak : 0x93714e, x - 0.36 + i * 0.09, z - 0.23, 0, 0.087, 0.46, 0.05);
  if (progress < 0.24) return;
  for (const side of [-1, 1]) {
    const px = x + side * 0.31;
    for (const end of [-1, 1]) {
      const pz = z + end * 0.19,
        top = 0.51 + end * 0.057;
      m.box(oak, px - 0.026, pz - 0.026, 0.05, 0.052, 0.052, top - 0.05);
      m.box(0xa28761, px - 0.011, pz + 0.025, top - 0.048, 0.022, 0.006, 0.015);
      if (progress >= 0.55)
        rod(m, 0x745236, [px, 0.31, pz], [px - side * 0.15, top - 0.025, pz], 0.025);
    }
    for (const y of [0.14, 0.31]) m.box(0x715038, px - 0.014, z - 0.19, y, 0.028, 0.38, 0.03);
  }
  if (progress < 0.55) return;
  for (const end of [-1, 1])
    m.box(0x74563c, x - 0.365, z + end * 0.19 - 0.025, 0.48 + end * 0.057, 0.73, 0.05, 0.055);
  for (let i = 0; i < Math.floor(12 * Math.min(1, Math.max(0, (progress - 0.6) / 0.4))); i++) {
    const left = x - 0.42 + i * 0.07,
      front = 0.308 + 0.012 * Math.sin(i * 17);
    const at = (u: number, d: number, h: number): Vertex => [left + u, 0.54 + 0.3 * d + h, z + d];
    const tone = [0x94724e, 0x806347, 0xa0805e, 0x8c7057, 0x715b46][i % 5];
    for (const [a, b, h] of [
      [0, 0.068, 0],
      [0.056, 0.079, 0.019],
    ]) {
      const top = [
        at(a, -0.31, h + 0.018),
        at(a, front, h + 0.018),
        at(b, front, h + 0.018),
        at(b, -0.31, h + 0.018),
      ];
      const bottom = [at(a, -0.31, h), at(a, front, h), at(b, front, h), at(b, -0.31, h)];
      m.face(tone, top);
      m.face(0x65503e, bottom);
      for (let j = 0; j < 4; j++) {
        const k = (j + 1) % 4;
        m.face(oak, [top[j], top[k], bottom[k], bottom[j]]);
      }
    }
    m.face(0x67523c, [
      at(0.016, front, 0.0185),
      at(0.022, front, 0.0185),
      at(0.028, front - 0.23, 0.0185),
    ]);
    for (const d of [-0.19, 0.19])
      m.round(iron, left + 0.034, z + d, 0.558 + 0.3 * d, 0.004, 0.004, 0.003, 5);
  }
}

/** Bark lining beneath the split roof covering, visible between shingles. */
export function lining(
  m: Mesh,
  x: number,
  z: number,
  halfWidth: number,
  depth: number,
  eaves: number,
  rise: number,
) {
  for (const side of [-1, 1]) {
    const edge = x + side * halfWidth;
    m.face(0x4e3a2a, [
      [edge, eaves - 0.005, z],
      [edge, eaves - 0.005, z + depth],
      [x, eaves + rise - 0.005, z + depth],
      [x, eaves + rise - 0.005, z],
    ]);
  }
}

/** Hoist and crank. The rope leaves the near tangent of the windlass and meets the pail bail. */
export function hoist(m: Mesh, x: number, z: number, rigged: boolean) {
  for (const side of [-1, 1]) {
    const px = x + side * 0.274;
    m.box(oak, px - 0.032, z - 0.032, 0.276, 0.064, 0.064, 0.563);
    m.box(iron, px - 0.034, z - 0.034, 0.555, 0.068, 0.068, 0.08);
    for (const end of [-1, 1]) rod(m, oak, [px, 0.68, z], [px, 0.812, z + end * 0.18], 0.021);
    m.box(0x735137, px - 0.028, z - 0.25, 0.81, 0.056, 0.5, 0.044);
  }
  // Paired rafters tie the plates together beneath the projecting shingle edges.
  for (const dz of [-0.24, 0, 0.24])
    for (const side of [-1, 1])
      rod(m, 0x674b34, [x + side * 0.409, 0.783, z + dz], [x, 0.966, z + dz], 0.018);

  if (!rigged) return;
  rod(m, oak, [x - 0.35, 0.6, z], [x + 0.38, 0.6, z], 0.045);
  rod(m, iron, [x + 0.38, 0.6, z], [x + 0.38, 0.455, z], 0.018);
  rod(m, oak, [x + 0.38, 0.455, z], [x + 0.467, 0.455, z], 0.015);
  for (let i = -6; i <= 6; i++)
    rod(
      m,
      i % 2 ? hemp : 0x927747,
      [x + i * 0.013, 0.6, z],
      [x + i * 0.013 + 0.011, 0.6, z],
      0.056,
    );
  rod(m, hemp, [x + 0.08, 0.6, z + 0.051], [x + 0.08, 0.412, z + 0.051], 0.006);
}

/** Pantry ledges stay within the tile, leaving the central step and trapline clear. */
export function provisions(m: Mesh, x: number, z: number, food: number, water: number) {
  for (const side of [-1, 1]) m.box(oak, x + side * 0.21 - 0.085, z + 0.26, 0.1, 0.17, 0.15, 0.024);
  for (let i = 0; i < Math.min(food, 3); i++) {
    const px = x - 0.21 + (i === 2 ? 0 : i * 0.074 - 0.037),
      pz = z + 0.34,
      y = i === 2 ? 0.19 : 0.124;
    m.round(0xc2a774, px, pz, y, 0.033, 0.045, 0.046, 9);
    m.round(0xb79969, px, pz, y + 0.046, 0.045, 0.015, 0.036, 9);
    m.round(0x554332, px, pz, y + 0.081, 0.016, 0.016, 0.007, 9);
    m.round(0xc4ab7c, px, pz, y + 0.088, 0.014, 0.026, 0.018, 9);
  }
  if (water) {
    m.round(oak, x + 0.21, z + 0.34, 0.124, 0.056, 0.069, 0.075, 12);
    m.round(0x987550, x + 0.21, z + 0.34, 0.199, 0.069, 0.056, 0.074, 12);
    for (const h of [0.14, 0.25]) m.round(iron, x + 0.21, z + 0.34, h, 0.063, 0.063, 0.012, 12);
    m.round(0x584332, x + 0.23, z + 0.34, 0.273, 0.009, 0.009, 0.005, 7);
  }
}
