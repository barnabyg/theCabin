import { autumnGrowing, type Garden } from "./garden";
import type { Mesh, Vertex } from "./mesh";
import { seeded } from "./scene3d-common";
import { CAPACITY, pailDrinks, type Stock } from "./world";

const tau = Math.PI * 2;

// Snow dusts plants and produce but leaves the crop readable. Open water stays visible.
function shed(m: Mesh, from: number, amount: number) {
  for (let i = from; i < m.raw.length; i++) m.raw[i].shedSnow = amount;
}

// Join successive sections without putting solid lids inside hollow vessels.
function band(m: Mesh, a: Vertex[], b: Vertex[], colors: number[]) {
  for (let i = 0; i < a.length; i++) {
    const j = (i + 1) % a.length;
    m.face(colors[i % colors.length], [a[i], a[j], b[j], b[i]]);
  }
}
function ring(x: number, y: number, z: number, r: number, n = 16): Vertex[] {
  return Array.from({ length: n }, (_, i) => [
    x + r * Math.cos((tau * i) / n),
    y,
    z + r * Math.sin((tau * i) / n),
  ]);
}

// A bent rod, with a round section perpendicular to the curve in the XY plane.
function bail(m: Mesh, x: number, y: number, z: number, r: number, wood: boolean) {
  let last: Vertex[] = [];
  for (let i = 0; i <= 14; i++) {
    const a = (Math.PI * i) / 14,
      ca = Math.cos(a),
      sa = Math.sin(a);
    const thickness = wood ? 0.007 : 0.003;
    const next: Vertex[] = Array.from({ length: 6 }, (_, j) => {
      const d = r + thickness * Math.cos((tau * j) / 6);
      return [x + d * ca, y + d * sa, z + thickness * Math.sin((tau * j) / 6)];
    });
    if (i) band(m, last, next, wood ? [i % 2 ? 0xbe9054 : 0xae783c] : [0x585950, 0x85877a]);
    last = next;
  }
}

function turnip(m: Mesh, x: number, y: number, z: number, r: number) {
  const neck = ring(x, y + r * 0.58, z, r * 0.82, 9);
  const belly = ring(x, y, z, r, 9);
  band(m, ring(x, y - r, z, r * 0.19, 9), belly, [0xd7c99f, 0xe7d7b5]);
  band(m, belly, neck, [0xb47283, 0xa26378, 0xc48995]);
  const top = ring(x, y + r * 0.72, z, r * 0.21, 9);
  band(m, neck, top, [0x834960, 0x93526b]);
  m.face(0x687c39, top);
}
function squash(m: Mesh, x: number, y: number, z: number, r: number, ripe: boolean) {
  const section = (height: number, width: number) =>
    ring(x, y + r * height, z, r * width, 20).map(
      ([u, v, w], i): Vertex => (i % 2 ? [u, v, w] : [x + (u - x) * 0.84, v, z + (w - z) * 0.84]),
    );
  const colors = ripe ? [0xd38a32, 0xb96724] : [0x748041, 0x50603b];
  const bottom = section(-0.67, 0.44),
    middle = section(0, 1),
    shoulder = section(0.63, 0.69),
    top = section(0.6, 0.11);
  band(m, bottom, middle, colors);
  band(m, middle, shoulder, colors);
  band(m, shoulder, top, colors);
  m.face(colors[1], bottom);
  m.round(0x716137, x, z, y + r * 0.59, r * 0.15, r * 0.085, r * 0.42, 6);
}

// A folded blade grows from a narrow stalk, broadens into lobes and bends
// back down at its tip. The lighter centre strip follows the midrib.
function leaf(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  a: number,
  size: number,
  broad: boolean,
  tone: number,
) {
  const c = Math.cos(a),
    s = Math.sin(a);
  const widths = broad
    ? [0.017, 0.026, 0.37, 0.29, 0.31, 0.016]
    : [0.017, 0.022, 0.16, 0.09, 0.23, 0.015];
  const point = (i: number, w: number): Vertex => {
    const t = i / 5;
    return [
      x + size * (c * t - s * w),
      y + size * (t * (1.65 - 1.14 * t) - Math.abs(w) * 0.48),
      z + size * (s * t + c * w),
    ];
  };
  for (let i = 1; i < widths.length; i++) {
    for (const side of [-1, 1]) {
      m.face(tone, [
        point(i - 1, side * 0.012),
        point(i - 1, side * widths[i - 1]),
        point(i, side * widths[i]),
        point(i, side * 0.012),
      ]);
    }
    m.face(0x9ca75e, [
      point(i - 1, -0.012),
      point(i - 1, 0.012),
      point(i, 0.012),
      point(i, -0.012),
    ]);
  }
}

export function gardenBed(m: Mesh, { crop }: Garden, x: number, z: number, seed: number) {
  const random = seeded(seed + 1),
    wet = crop?.watered || crop?.moist;
  const ridgeTones = wet ? [0x453124, 0x493427, 0x412e22] : [0x795537, 0x80593b, 0x755033];
  const earth = wet ? [0x453124, 0x36271c, 0x50382b] : [0x795537, 0x65452f, 0x886344];
  m.box(earth[1], x - 0.4, z - 0.36, 0, 0.8, 0.72, 0.055);
  for (const side of [-1, 1]) {
    const bx = x + side * 0.42,
      bz = z + side * 0.38;
    m.box(0x876342, x - 0.44, bz - 0.02, 0, 0.88, 0.04, 0.09);
    m.box(0x99754f, bx - 0.02, z - 0.36, 0, 0.04, 0.72, 0.087);
    for (let i = 0; i < 10; i++) {
      const p = random() * 0.6 - 0.34;
      const offset = random() * 0.028 - 0.014;
      m.face(0x664832, [
        [x + p, 0.0902, bz + offset],
        [x + p + 0.16, 0.0902, bz + offset + 0.002],
        [x + p + 0.04, 0.0902, bz + offset + 0.004],
      ]);
      m.face(0x744e32, [
        [bx + offset, 0.0872, z + p],
        [bx + offset + 0.002, 0.0872, z + p + 0.16],
        [bx + offset + 0.004, 0.0872, z + p + 0.04],
      ]);
    }
    for (const end of [-1, 1]) {
      const px = x + end * 0.4;
      m.round(0x715039, px, bz, 0, 0.025, 0.024, 0.123, 6);
      m.round(0xc39761, px, bz, 0.123, 0.024, 0.018, 0.003, 6);
      m.round(0x916d49, px, bz, 0.126, 0.011, 0.01, 0.001, 6);
    }
  }
  for (const row of [-0.24, 0, 0.24]) {
    const ridge = (i: number): Vertex[] => {
      const u = x - 0.39 + i * 0.065,
        v = z + row + (random() - 0.5) * 0.015;
      return [
        [u, 0.055, v - 0.105],
        [u, 0.083 + random() * 0.012, v - 0.026],
        [u, 0.083 + random() * 0.012, v + 0.028],
        [u, 0.055, v + 0.105],
      ];
    };
    let previous = ridge(0);
    for (let i = 1; i <= 12; i++) {
      const next = ridge(i);
      for (let j = 0; j < 3; j++)
        m.face(ridgeTones[(i + j) % 3], [previous[j], previous[j + 1], next[j + 1], next[j]]);
      previous = next;
      // Scatter crumbs in the trenches and break up the ridge with angular clods.
      for (let k = 0; k < 4; k++) {
        const cx = x - 0.39 + (i - 1 + random()) * 0.065,
          cz = z + row + (random() - 0.5) * 0.095;
        const r = 0.004 + random() * 0.013;
        m.round(earth[k % 3], cx, cz, 0.067, r, r * 0.45, 0.018 + random() * 0.017, 4, k);
      }
      const u = x - 0.39 + random() * 0.78,
        v = z + row + (random() < 0.5 ? -1 : 1) * 0.099;
      m.round(earth[i % 3], u, v, 0.055, 0.014, 0.006, 0.012, 5);
      if (crop?.watered)
        m.face(0x827561, [
          [u, 0.057, v],
          [u + 0.022, 0.057, v],
          [u, 0.057, v + 0.006],
        ]);
    }
  }
  if (!crop) return;
  const broad = crop.variety === "squash",
    growth = Math.min(1, crop.days / autumnGrowing.crops[crop.variety].days);
  // A split tally stick distinguishes a newly sown bed from bare harvested soil.
  m.box(0xc49b64, x - 0.37, z - 0.33, 0.05, 0.035, 0.012, 0.119);
  for (let i = 0; i < (broad ? 2 : 1); i++)
    m.box(0x57422c, x - 0.37, z - 0.331, 0.145 + i * 0.01, 0.035, 0.002, 0.004);
  if (!growth) return;
  const firstPlant = m.raw.length;
  for (const row of [-0.24, 0, 0.24])
    for (const col of [-0.25, 0, 0.25]) {
      const u = x + col + (random() - 0.5) * 0.022,
        v = z + row,
        angle = random() * tau;
      const size = (0.027 + 0.096 * Math.sqrt(growth)) * (0.91 + random() * 0.15);
      const radius = growth > 0.44 ? 0.012 + 0.05 * (growth - 0.44) : 0;
      if (radius) {
        if (broad) {
          // The fruit rests beside the crown, attached by a short runner.
          const side = Math.cos(angle) > 0 ? 1 : -1;
          const fruitX = u + side * 0.057;
          m.face(0x617337, [
            [u, 0.094, v - 0.004],
            [fruitX, 0.092, v - 0.004],
            [fruitX, 0.092, v + 0.004],
            [u, 0.094, v + 0.004],
          ]);
          squash(m, fruitX, 0.08 + radius * 0.8, v, radius * 1.4, growth === 1);
        } else turnip(m, u, 0.086 + radius * 0.46, v, radius);
      }
      const base = 0.087 + (broad ? 0 : radius * 1.1);
      if (!radius || broad) m.round(0x66803a, u, v, 0.073, 0.004, 0.003, 0.02, 5);
      for (let i = 0; i < 7; i++) {
        const length = size * (0.74 + random() * 0.29);
        if (i < 2 + Math.floor(growth * 5))
          leaf(
            m,
            u,
            base,
            v,
            angle + i * 2.4,
            length,
            broad,
            [0x557539, 0x719347, 0x476a38][i % 3],
          );
      }
    }
  shed(m, firstPlant, 0.84);
}

export function vessel(m: Mesh, x: number, z: number, y: number, count: number, can = false) {
  const wall = (h: number, r: number) => ring(x, y + h, z, r, 12);
  const base = wall(0, 0.056),
    lip = wall(0.113, 0.074);
  const surface = 0.021 + 0.078 * Math.min(1, count / (can ? CAPACITY : pailDrinks));
  const radius = 0.049 + surface * 0.16;
  const water = wall(surface, radius);
  const shell = can ? [0x637873, 0x697f7a] : [0x946b43, 0xb68b57, 0x88633e];
  band(m, base, lip, shell);
  m.face(shell[0], base);
  band(m, lip, wall(0.113, 0.067), can ? [0x95a8a0] : [0xc59b67]);
  band(m, wall(0.113, 0.067), water, can ? [0x445954] : [0x62462e]);
  const surfaceStart = m.raw.length;
  m.face(0x40727b, water);
  m.face(0x9fc9bf, [
    [x - radius * 0.68, y + surface + 0.0005, z],
    [x + radius * 0.28, y + surface + 0.0005, z + 0.009],
    [x - radius * 0.22, y + surface + 0.0005, z + 0.011],
  ]);
  shed(m, surfaceStart, 1);
  for (const h of [0.012, 0.086])
    band(m, wall(h, 0.058 + h * 0.16), wall(h + 0.008, 0.059 + h * 0.16), [0x52574e]);
  bail(m, x, y + 0.099, z, 0.073, false);
  for (const side of [-1, 1])
    m.box(0x686759, x + side * 0.071 - 0.004, z - 0.009, y + 0.085, 0.008, 0.018, 0.02);
  if (!can) return;
  // Hollow tapered spout, including the dark mouth and rolled lip.
  const section = (u: number, h: number, r: number): Vertex[] =>
    ring(0, 0, 0, r, 10).map(([dx, , dz]) => [x + u - dx * 0.69, y + h + dx * 0.72, z + dz]);
  const mouth = section(0.159, 0.143, 0.016);
  band(m, section(0.041, 0.039, 0.024), mouth, shell);
  band(m, mouth, section(0.162, 0.146, 0.012), [0xb1a878]);
  m.face(0x383d34, section(0.162, 0.146, 0.012));
}

export function basket(m: Mesh, x: number, z: number, y: number, count: number) {
  // The game pools bought and harvested food. Show representative produce,
  // with more pieces as the basket fills, without inventing a saved variety.
  const course = (i: number) => ring(x, y + i * 0.012, z, 0.09 + i * 0.006);
  m.face(0x705034, course(0));
  for (let i = 0; i < 7; i++)
    band(m, course(i), course(i + 1), i % 2 ? [0xba8951, 0x906234] : [0x966533, 0xc19257]);
  band(m, course(7), ring(x, y + 0.094, z, 0.133), [0xd1a365, 0xb88950]);
  band(m, ring(x, y + 0.094, z, 0.133), ring(x, y + 0.094, z, 0.124), [0xd4a86d]);
  band(m, ring(x, y + 0.094, z, 0.124), ring(x, y + 0.055, z, 0.104), [0x78522d]);
  m.face(0x513823, ring(x, y + 0.055, z, 0.104));
  bail(m, x, y + 0.09, z, 0.13, true);
  const contents = m.raw.length;
  const positions = [
    [0, 0],
    [-0.07, 0.04],
    [0.067, -0.046],
    [-0.063, -0.05],
    [0.062, 0.048],
    [0, -0.076],
    [0, 0.077],
    [0, 0],
  ];
  for (let i = 0; i < Math.min(count, positions.length); i++) {
    const [dx, dz] = positions[i],
      u = x + dx,
      v = z + dz,
      h = y + (i === 7 ? 0.143 : 0.094);
    if (i % 3 === 1) squash(m, u, h, v, 0.042, true);
    else {
      turnip(m, u, h, v, 0.037);
      for (let j = 0; j < 3; j++) leaf(m, u, h + 0.026, v, i + j * 2.1, 0.033, false, 0x708240);
    }
  }
  shed(m, contents, 0.9);
}

export function supplies(
  m: Mesh,
  stock: Stock,
  x: number,
  z: number,
  floor: number,
  site?: string,
) {
  // Stand harvested supplies on the soil instead of burying them in the bed.
  const y = floor + (site === "Garden" ? 0.09 : 0);
  const pantry = site === "Pantry";
  if (stock.food)
    basket(m, x + (pantry ? 0.18 : -0.075), z + (pantry ? 0.36 : 0.31), y, stock.food);
  if (stock.water)
    vessel(m, x + (pantry ? 0.407 : -0.33), z + (pantry ? 0.4 : 0.31), y, stock.water);
  if (stock.wateringCan) {
    if (pantry) {
      // Turn the spout south along the pantry's east wall.
      const previous = m.place;
      m.place = ([u, h, v]) => {
        const point: Vertex = [x + 0.407 - v, h, z - 0.35 + u];
        return previous ? previous(point) : point;
      };
      vessel(m, 0, 0, y, stock.wateringCan, true);
      m.place = previous;
    } else vessel(m, x + 0.23, z + (stock.fur ? -0.25 : 0.31), y, stock.wateringCan, true);
  }
}
