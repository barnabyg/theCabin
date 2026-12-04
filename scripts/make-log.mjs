// Editable source for the spruce billet. Run with Node 24 from the repository root.
// All shapes and maps are original, generated here with no external inputs.
import { writeFileSync } from "node:fs";
import { crc32, deflateSync } from "node:zlib";
import * as THREE from "three";

const tau = 2 * Math.PI;
const size = 768;
const clamp = (v) => Math.max(0, Math.min(v, 1));
const byte = (v) => Math.round(255 * clamp(v));
const mix = (a, b, t) => a + (b - a) * t;
function hash(x, y) {
  let n = Math.imul(x, 1597334677) ^ Math.imul(y, 3812015801);
  n = Math.imul(n ^ (n >>> 16), 2246822519);
  return ((n ^ (n >>> 13)) >>> 0) / 2147483648 - 1;
}
function noise(x, y, period = 0) {
  const i = Math.floor(x),
    j = Math.floor(y);
  const sample = (u, v) => hash(period ? ((u % period) + period) % period : u, v);
  const smooth = (t) => t * t * (3 - 2 * t);
  const a = smooth(x - i),
    b = smooth(y - j);
  return mix(
    mix(sample(i, j), sample(i + 1, j), a),
    mix(sample(i, j + 1), sample(i + 1, j + 1), a),
    b,
  );
}

// Wavy strips of lifting bark, broken by short fissures and a cut branch scar.
function bark(u, v) {
  const n = (x, y) => noise(u * x, v * y, x);
  const fibre = n(320, 55),
    fleck = n(500, 310);
  const drift = 0.009 * n(8, 4) + 0.003 * n(42, 14) + 0.001 * fibre;
  const dx = u - 0.28,
    dy = v - 0.37;
  const knot = Math.hypot(dx, dy * 0.75);
  const w = u + drift + dx * 0.9 * Math.exp(-knot * knot * 190);
  const flake = noise(w * 70, v * 13, 70),
    ridge = noise(w * 28, v * 4, 28);
  const split = clamp((0.18 - Math.abs(ridge + 0.22 * flake + 0.06 * fibre)) * 7);
  const shade = 0.1 * n(9, 3) + 0.085 * flake + 0.07 * fibre + 0.055 * fleck - 0.23 * split;
  const grey = clamp(n(17, 9) + flake * 0.45) * 0.15;
  if (knot + drift * 0.4 < 0.033) {
    const ring = Math.sin(knot * 800 + 3 * flake);
    return [0.34 + 0.08 * ring + shade, 0.2 + shade, 0.11 + shade, 0.7, 1 + ring * 0.25];
  }
  return [
    0.4 + shade + grey,
    0.29 + shade + grey,
    0.21 + shade + grey,
    0.83 + split * 0.13 - fleck * 0.06,
    1.8 * flake + 0.45 * fibre + fleck * 0.28 - 4 * split,
  ];
}

// Cross sections have separate heartwood, pale sapwood, growth rings and radial checks.
function end(x, y, side) {
  const grain = noise(x * 136, y * 132);
  const wobble = 0.025 * noise(x * 4, y * 4) + 0.007 * grain;
  const r = Math.hypot(x, y) + wobble;
  const a = Math.atan2(y, x);
  const d = Math.hypot(x + 0.085 * side, y - 0.06) + wobble;
  const late = Math.max(0, Math.cos(128 * d + 2 * Math.sin(21 * d))) ** 4;
  const crack = [0.46, 2.6, 4.1].some(
    (angle, i) =>
      r > 0.22 + 0.24 * i && Math.abs(Math.sin((a - angle * side + wobble) * 0.5)) * r < 0.005,
  );
  if (r > 0.93 || crack) {
    const tone = 0.23 + 0.085 * grain;
    return [tone, tone * 0.69, tone * 0.48, 0.91, -2];
  }
  const sap = clamp((r - 0.68) * 10);
  const t = 0.07 * grain - 0.12 * late + 0.035 * noise(x * 14, y * 17);
  return [
    0.76 + 0.11 * sap + t,
    0.5 + 0.2 * sap + t,
    0.29 + 0.15 * sap + t,
    0.65 + 0.09 * grain,
    0.24 * grain - 0.21 * late,
  ];
}

// Top half wraps the trunk. Bottom quadrants hold the two ends with mipmap gutters.
const colour = Buffer.alloc(size * size * 3),
  normal = Buffer.alloc(colour.length),
  rough = Buffer.alloc(colour.length);
const height = new Float32Array(size * size);
for (let i = 0; i < height.length; i++) {
  const u = ((i % size) + 0.5) / size,
    v = (Math.floor(i / size) + 0.5) / size;
  const [r, g, b, s, h] =
    v < 0.5
      ? bark(u, (v - 0.01) / 0.48)
      : end((u - (u < 0.5 ? 0.25 : 0.75)) / 0.225, (v - 0.75) / 0.225, u < 0.5 ? -1 : 1);
  colour.set([byte(r), byte(g), byte(b)], 3 * i);
  rough[3 * i + 1] = byte(s);
  height[i] = h;
}
for (let i = 0; i < height.length; i++) {
  const x = ((height[i - 1] ?? 0) - (height[i + 1] ?? 0)) * 0.48;
  const y = ((height[i + size] ?? 0) - (height[i - size] ?? 0)) * 0.32;
  const length = Math.hypot(x, y, 1);
  normal.set(
    [x, y, 1].map((v) => byte(0.5 + (0.5 * v) / length)),
    3 * i,
  );
}

// A slightly tapered, fluted trunk. Separate cap vertices keep the sawn edges sharp.
const positions = [],
  uv = [],
  indices = [];
const sides = 80,
  sections = 24;
function edge(u, t) {
  const a = tau * u;
  const r =
    0.06 *
    (1 -
      0.065 * t +
      0.036 * Math.sin(3 * a + t) +
      0.023 * Math.cos(5 * a) +
      0.035 * noise(u * 34, t * 3, 34));
  return [r * Math.cos(a), 0.06 + r * Math.sin(a), 0.32 * (t - 0.5) + 0.0015 * Math.sin(a * 7 + t)];
}
for (let row = 0; row <= sections; row++) {
  for (let k = 0; k <= sides; k++) {
    const u = k / sides,
      t = row / sections,
      i = positions.length / 3;
    positions.push(...edge(u, t));
    uv.push(u, 0.01 + 0.48 * t);
    if (k < sides && row < sections) {
      const next = i + sides + 1;
      indices.push(i, i + 1, next, next, i + 1, next + 1);
    }
  }
}
for (const t of [0, 1]) {
  const centre = positions.length / 3,
    c = t ? 0.75 : 0.25;
  positions.push(0, 0.06, 0.32 * (t - 0.5));
  uv.push(c, 0.75);
  for (let k = 0; k < sides; k++) {
    const u = k / sides,
      a = tau * u;
    positions.push(...edge(u, t));
    uv.push(c + 0.225 * Math.cos(a), 0.75 + 0.225 * Math.sin(a));
    const i = centre + 1 + k,
      j = centre + 1 + ((k + 1) % sides);
    indices.push(centre, t ? i : j, t ? j : i);
  }
}
const mesh = new THREE.BufferGeometry();
mesh.setIndex(indices);
mesh.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
mesh.computeVertexNormals();
mesh.computeBoundingBox();

// Write standard RGB PNGs and a self-contained GLB without a native image dependency.
function word(value, big = false) {
  const b = Buffer.alloc(4);
  if (big) b.writeUInt32BE(value);
  else b.writeUInt32LE(value);
  return b;
}
function png(pixels) {
  function chunk(tag, data) {
    const body = Buffer.concat([Buffer.from(tag), data]);
    return Buffer.concat([word(data.length, true), body, word(crc32(body), true)]);
  }
  // Choose a lossless PNG predictor per row by the sum of absolute signed residuals.
  const rows = [];
  const stride = 3 * size;
  for (let y = 0; y < size; y++) {
    const candidates = Array.from({ length: 4 }, (_, filter) => ({
      filter,
      score: 0,
      data: Buffer.alloc(stride),
    }));
    for (let x = 0; x < stride; x++) {
      const i = y * stride + x;
      const left = x < 3 ? 0 : pixels[i - 3],
        up = y ? pixels[i - stride] : 0;
      const predictions = [0, left, up, Math.floor((left + up) / 2)];
      for (const row of candidates) {
        const delta = (pixels[i] - predictions[row.filter]) & 255;
        row.data[x] = delta;
        row.score += Math.min(delta, 256 - delta);
      }
    }
    const best = candidates.sort((a, b) => a.score - b.score)[0];
    rows.push(Buffer.from([best.filter]), best.data);
  }
  return Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"),
    chunk(
      "IHDR",
      Buffer.concat([word(size, true), word(size, true), Buffer.from([8, 2, 0, 0, 0])]),
    ),
    chunk("IDAT", deflateSync(Buffer.concat(rows), { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
const pad = (bytes, value = 0) =>
  Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4, value)]);
const parts = [],
  bufferViews = [];
function append(bytes) {
  const byteOffset = parts.reduce((n, p) => n + p.length, 0);
  parts.push(pad(bytes));
  return bufferViews.push({ buffer: 0, byteOffset, byteLength: bytes.length }) - 1;
}
function attribute(array, type, width, componentType = 5126) {
  return {
    bufferView: append(Buffer.from(array.buffer)),
    componentType,
    type,
    count: array.length / width,
  };
}
const accessors = [
  {
    ...attribute(mesh.attributes.position.array, "VEC3", 3),
    min: mesh.boundingBox.min.toArray(),
    max: mesh.boundingBox.max.toArray(),
  },
  attribute(mesh.attributes.normal.array, "VEC3", 3),
  attribute(new Float32Array(uv), "VEC2", 2),
  attribute(new Uint16Array(indices), "SCALAR", 1, 5123),
];
const images = [colour, normal, rough].map((map) => ({
  bufferView: append(png(map)),
  mimeType: "image/png",
}));
const bin = Buffer.concat(parts);
const json = pad(
  Buffer.from(
    JSON.stringify({
      asset: { version: "2.0", generator: "The Cabin / scripts/make-log.mjs" },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ name: "Spruce billet", mesh: 0 }],
      meshes: [
        {
          primitives: [
            { attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, material: 0 },
          ],
        },
      ],
      materials: [
        {
          name: "Spruce bark and end grain",
          pbrMetallicRoughness: {
            baseColorTexture: { index: 0 },
            metallicFactor: 0,
            metallicRoughnessTexture: { index: 2 },
          },
          normalTexture: { index: 1 },
        },
      ],
      textures: images.map((_, source) => ({ source })),
      images,
      accessors,
      bufferViews,
      buffers: [{ byteLength: bin.length }],
    }),
  ),
  32,
);
writeFileSync(
  new URL("../src/art/log.glb", import.meta.url),
  Buffer.concat([
    Buffer.from("glTF"),
    word(2),
    word(28 + json.length + bin.length),
    word(json.length),
    Buffer.from("JSON"),
    json,
    word(bin.length),
    Buffer.from("BIN\0"),
    bin,
  ]),
);
