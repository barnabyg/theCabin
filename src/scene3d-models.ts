import { wind } from "./scene3d-wind";
import * as THREE from "three";
import { previewSettler } from "./preview-settler";
import { type Cabin, footprint } from "./cabin";
import { Mesh, type Vertex } from "./mesh";
import { cabinPlace, pileSpot } from "./cabin-layout";
import { geometryOf } from "./scene3d-common";
import { foliageAtlas } from "./scene3d-foliage";
import { laidLogs } from "./log-layout";
import { plans } from "./outbuilding";
import { drawnDays } from "./garden";
import type { Plot } from "./world";

// Detailed models for the 3D view. They follow the game's footprints and heights so
// picking, marks and the camera framing line up, and carry the surface detail a free
// camera can get close to.

// --- Colour and randomness -------------------------------------------------------------------
export function shade(color: number, f: number) {
  const c = (shift: number) => Math.max(0, Math.min(255, Math.round(((color >> shift) & 255) * f)));
  return (c(16) << 16) | (c(8) << 8) | c(0);
}
export function blend(a: number, b: number, t: number) {
  const c = (shift: number) =>
    Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t);
  return (c(16) << 16) | (c(8) << 8) | c(0);
}
/** A repeatable generator from any number, so each object keeps its shape between rebuilds. */
export function rng(seed: number) {
  let s = (Math.abs(Math.floor(seed * 9973 + 17)) % 2147483646) + 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}
const lerp = (a: Vertex, b: Vertex, t: number): Vertex => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const add = (a: Vertex, b: Vertex, s = 1): Vertex => [
  a[0] + b[0] * s,
  a[1] + b[1] * s,
  a[2] + b[2] * s,
];

// --- Shared material -----------------------------------------------------------------------
/** Season and weather on every model: snow settles on upward faces, rain darkens. */
export const modelLook = {
  modelSnow: { value: 0 },
  modelWet: { value: 0 },
  modelCold: { value: 0 },
};
/** Vertex-coloured models in the 3D view. Some faces are modelled for one side only. */
export const detailMaterial = new THREE.MeshLambertMaterial({
  vertexColors: true,
  side: THREE.DoubleSide,
});
/** Snow, rain and cold on a model material's diffuse colour. */
function wearLook(shader: THREE.WebGLProgramParametersWithUniforms) {
  Object.assign(shader.uniforms, modelLook);
  shader.vertexShader = shader.vertexShader
    .replace(
      "#include <common>",
      `#include <common>
varying vec3 vSnowAt;`,
    )
    .replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>
vec4 snowAt = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
snowAt = instanceMatrix * snowAt;
#endif
vSnowAt = (modelMatrix * snowAt).xyz;`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      "#include <common>",
      `#include <common>
varying vec3 vSnowAt;
uniform float modelSnow, modelWet, modelCold;`,
    )
    .replace(
      "#include <normal_fragment_maps>",
      `#include <normal_fragment_maps>
if (modelSnow > 0.0) {
  float facing = dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
  float grain = fract(sin(dot(floor(vSnowAt.xz * 18.0 + vSnowAt.y * 7.0), vec2(12.9898, 78.233))) * 43758.5453);
  float cover = smoothstep(0.25, 0.6, facing * modelSnow + (grain - 0.5) * 0.25 - (1.0 - modelSnow) * 0.4);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.96), cover);
}
diffuseColor.rgb *= 1.0 - modelWet * 0.28;
diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.88, 0.95, 1.1), modelCold);`,
    );
}
detailMaterial.onBeforeCompile = wearLook;
/**
 * Pine needle cards: the foliage atlas, cut out where it is transparent, tinted by vertex
 * colour, and dressed for the season like the rest of the model.
 */
export const needleMaterial = new THREE.MeshLambertMaterial({
  color: 0xb6c19a,
  vertexColors: true,
  side: THREE.DoubleSide,
  // Geometry checks run without a browser canvas.
  map: typeof document === "undefined" ? null : foliageAtlas(),
  alphaTest: 0.42,
  alphaToCoverage: true,
});
needleMaterial.onBeforeCompile = wearLook;
wind(needleMaterial);
/** The materials for a model's geometry: its faces, then any foliage cards. */
export function modelMaterials(
  geometry: THREE.BufferGeometry,
  faces: THREE.Material = detailMaterial,
) {
  return geometry.groups.length ? [faces, needleMaterial] : faces;
}
export function detailed(
  geometry: THREE.BufferGeometry,
  material: THREE.Material = detailMaterial,
) {
  const object = new THREE.Mesh(geometry, modelMaterials(geometry, material));
  object.castShadow = object.receiveShadow = true;
  return object;
}

// --- Timber -----------------------------------------------------------------------------------
// Partition the end into flush bands. Offset the pith so the growth rings narrow
// on one side. A partial arc gives the same grain on a quarter of a stem.
function growthRings(mesh: Mesh, rim: Vertex[], pith: Vertex, closed: boolean) {
  let outer = rim;
  for (const [fraction, color] of [
    [0.89, 0x59402f],
    [0.74, 0xe0b77e],
    [0.69, 0xad7745],
    [0.47, 0xd6a365],
    [0.42, 0xb07d4c],
    [0.17, 0xc8955e],
    [0, 0x986538],
  ]) {
    const inner = rim.map((p) => lerp(pith, p, fraction));
    for (let i = 0; i < rim.length - (closed ? 0 : 1); i++) {
      const j = (i + 1) % rim.length;
      mesh.face(
        color,
        fraction ? [outer[i], outer[j], inner[j], inner[i]] : [outer[i], outer[j], pith],
      );
    }
    outer = inner;
  }
}
function endCap(mesh: Mesh, ring: Vertex[], centre: Vertex) {
  growthRings(mesh, ring, lerp(centre, ring[0], 0.12), true);
}

// Long tapering fissures share edges with the surrounding surface. There are
// no decals hovering above the wood or coplanar faces fighting at a distance.
function grain(
  mesh: Mesh,
  a: Vertex,
  b: Vertex,
  c: Vertex,
  d: Vertex,
  color: number,
  random: () => number,
  split = false,
) {
  const t = 0.22 + random() * 0.52;
  const root = lerp(a, b, t),
    lip = lerp(a, b, t + (split ? 0.045 : 0.12));
  const tip = lerp(d, c, t + (random() - 0.5) * 0.24);
  mesh.face(color, [a, root, tip, d]);
  mesh.face(shade(color, split ? 0.78 : 0.59), [root, lip, tip]);
  mesh.face(shade(color, 1.09), [lip, b, c, tip]);
}
/** A round log with bark and ringed ends, lying along x or z from (x, z). */
export function log3d(
  mesh: Mesh,
  x: number,
  z: number,
  base: number,
  length: number,
  radius: number,
  alongX: boolean,
  seed: number,
  ends: [boolean, boolean] | "plain" = [true, true],
  bark = 0x7f5d3f,
) {
  const sides = ends === "plain" ? 6 : 9;
  const random = rng(seed);
  const wobble = Array.from({ length: sides }, () => 0.9 + 0.18 * random());
  const ring = (offset: number, scale: number) =>
    Array.from({ length: sides }, (_, i): Vertex => {
      const a = (i * 2 * Math.PI) / sides,
        r = radius * wobble[i] * scale;
      const u = r * Math.cos(a),
        v = r * Math.sin(a);
      return alongX
        ? [x + offset, base + radius - u, z + v]
        : [x + u, base + radius - v, z + offset];
    });
  const start = ring(0, 1),
    end = ring(length, 0.93);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    const color = shade(bark, 0.74 + 0.42 * random());
    if (ends === "plain") mesh.face(color, [start[i], start[j], end[j], end[i]]);
    else if (i % 2) grain(mesh, start[i], start[j], end[j], end[i], color, random);
    else grain(mesh, end[j], end[i], start[i], start[j], color, random);
  }
  if (ends === "plain") {
    mesh.face(0xcf9f66, start);
    mesh.face(0xcf9f66, end);
    return;
  }

  const centre = (offset: number): Vertex =>
    alongX ? [x + offset, base + radius, z] : [x, base + radius, z + offset];
  if (ends[0]) endCap(mesh, start, centre(0));
  if (ends[1]) endCap(mesh, end, centre(length));
}

/**
 * Logs laid in a three-two-one stack. A larger pile,
 * such as 30 logs for a realistic cabin stage, draws as these six, so it stays cheap; labels give
 * the count.
 */
export function logPile3d(
  mesh: Mesh,
  x: number,
  z: number,
  floor: number,
  count: number,
  seed: number,
  alongX = false,
  distant = false,
) {
  for (const [j, log] of laidLogs(x, z, count, alongX).entries())
    log3d(
      mesh,
      log.x,
      log.z,
      floor + log.height,
      log.length,
      log.radius,
      alongX,
      seed + j,
      distant ? "plain" : undefined,
    );
}

// Alternate bark and exposed split faces. Local coordinates are tiles, Y up.
function billet(
  mesh: Mesh,
  x: number,
  z: number,
  base: number,
  length: number,
  r: number,
  seed: number,
  across = false,
) {
  const random = rng(seed);
  const sign = Math.floor(seed / 2) % 2 ? 1 : -1;
  const height = (v: number) => base + (seed % 2 ? r - v : v);
  const section = (offset: number, scale: number) => {
    const point = (u: number, v: number): Vertex =>
      across
        ? [x + offset, height(v), z + sign * (u - r / 2)]
        : [x + sign * (u - r / 2), height(v), z + offset];
    const arc = Array.from({ length: 6 }, (_, i) => {
      const angle = (i * Math.PI) / 10;
      return point(scale * r * Math.cos(angle), scale * r * Math.sin(angle));
    });
    const centre = point(0, 0);
    growthRings(mesh, arc, centre, false);
    return [centre, ...arc];
  };
  const front = section(0, 1),
    back = section(length, 0.97);
  for (let i = 0; i < front.length; i++) {
    const j = (i + 1) % front.length,
      split = i === 0 || j === 0;
    grain(
      mesh,
      front[i],
      front[j],
      back[j],
      back[i],
      shade(split ? 0xdab27b : 0x634631, 0.9 + random() * 0.18),
      random,
      split,
    );
  }
}
function firewood3d(mesh: Mesh, x: number, z: number, floor: number, count: number, seed: number) {
  const random = rng(seed);
  for (let i = 0; i < Math.min(6, count); i++)
    billet(
      mesh,
      x - 0.3 + (i % 3) * 0.074,
      z + 0.12 + (random() - 0.5) * 0.03,
      floor + Math.floor(i / 3) * 0.064,
      0.24 + random() * 0.04,
      0.068,
      seed + i,
    );
}
// --- Camp -------------------------------------------------------------------------------------
/**
 * A canvas ridge tent on the back half of the tile at centre (x, z): two pitched sheets over a
 * ridge pole running east to west, a closed west gable and a dark open door at the east end.
 */
export function tent3d(x: number, z: number) {
  const mesh = new Mesh();
  const half = 0.3,
    north = z - 0.44,
    south = z - 0.02,
    ridge = 0.42,
    mid = (north + south) / 2;
  const canvas = 0xd9cfb4;
  // The sheets run east to west, with the ridge along x at the tile's back half.
  mesh.face(shade(canvas, 0.86), [
    [x - half, 0, north],
    [x + half, 0, north],
    [x + half, ridge, mid],
    [x - half, ridge, mid],
  ]);
  mesh.face(canvas, [
    [x - half, ridge, mid],
    [x + half, ridge, mid],
    [x + half, 0, south],
    [x - half, 0, south],
  ]);
  // Raised lap seams catch the light along both pitches.
  for (const edge of [north, south]) {
    for (const panel of [-0.15, 0.15]) {
      const seam = x + panel;
      mesh.face(0xb9a57e, [
        [seam, ridge + 0.003, mid],
        [seam + 0.012, ridge + 0.003, mid],
        [seam + 0.012, 0.003, edge],
        [seam, 0.003, edge],
      ]);
    }
  }
  for (const end of [-1, 1]) {
    const peg = x + end * 0.44;
    mesh.round(0x715138, peg, mid, 0, 0.012, 0.014, 0.055, 5);
    const pole = x + end * (half + 0.023);
    mesh.face(0xb39971, [
      [pole, ridge + 0.02, mid - 0.004],
      [pole, ridge + 0.02, mid + 0.004],
      [peg, 0.04, mid + 0.004],
      [peg, 0.04, mid - 0.004],
    ]);
  }
  // Gable ends: the west one closed, the east one a door flap drawn open.
  mesh.face(shade(canvas, 0.78), [
    [x - half, 0, north],
    [x - half, ridge, mid],
    [x - half, 0, south],
  ]);
  mesh.face(shade(canvas, 0.78), [
    [x + half, 0, north],
    [x + half, ridge, mid],
    [x + half, 0, mid],
  ]);
  mesh.face(0x3b3428, [
    [x + half, 0, mid],
    [x + half, ridge, mid],
    [x + half, 0, south],
  ]);
  // Poles at each end and a short ridge overhang.
  for (const end of [-1, 1])
    mesh.box(0x6e5238, x + end * (half + 0.02) - 0.012, mid - 0.012, 0, 0.024, 0.024, ridge + 0.05);
  mesh.box(0x6e5238, x - half - 0.04, mid - 0.01, ridge + 0.01, 2 * half + 0.08, 0.02, 0.02);
  return mesh;
}

/**
 * A campfire in a ring of stones at the front corner of the tile at centre (x, z), with its
 * unburnt pieces crossed in the ring and, while lit, a low flame.
 */
export function campfire3d(x: number, z: number, fuel: number, lit: boolean, seed: number) {
  const mesh = new Mesh();
  const cx = x + 0.28,
    cz = z + 0.26;
  const random = rng(seed);
  for (let i = 0; i < 7; i++) {
    const a = (i * 2 * Math.PI) / 7;
    const r = 0.035 + random() * 0.015;
    mesh.round(
      shade(0x8f9284, 0.75 + random() * 0.35),
      cx + Math.cos(a) * 0.13,
      cz + Math.sin(a) * 0.13,
      0,
      r,
      r * 0.6,
      0.045,
      5,
      random(),
    );
  }
  mesh.round(0x2e2a25, cx, cz, 0.002, 0.1, 0.1, 0.008, 8);
  // Ash at the edge stays pale even after the last embers die.
  for (let i = 0; i < 12; i++) {
    const angle = random() * Math.PI * 2;
    const radius = 0.035 + random() * 0.06;
    mesh.round(
      lit && i % 3 === 0 ? 0xd95c28 : 0x736c61,
      cx + Math.cos(angle) * radius,
      cz + Math.sin(angle) * radius,
      0.011,
      0.016,
      0.009,
      0.012,
      5,
    );
  }
  for (let i = 0; i < Math.min(3, fuel); i++) {
    const alongX = i !== 1;
    log3d(
      mesh,
      cx - (alongX ? 0.1 : 0),
      cz - (alongX ? 0.04 - i * 0.04 : 0.1),
      i === 1 ? 0.044 : 0.012,
      0.2,
      0.022,
      alongX,
      seed + i,
      [true, true],
      0x4c3529,
    );
  }
  if (lit) {
    for (const [dx, dz, height, color] of [
      [-0.025, -0.012, 0.12, 0xe16b29],
      [0.018, 0, 0.15, 0xff9637],
      [-0.01, 0.027, 0.08, 0xffcf65],
    ])
      mesh.round(color, cx + dx, cz + dz, 0.048, 0.035, 0.003, height, 5);
  }
  return mesh;
}

// --- Stone ------------------------------------------------------------------------------------
const icosahedron = (() => {
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const p = geometry.getAttribute("position");
  const triangles: Vertex[][] = [];
  for (let i = 0; i < p.count; i += 3)
    triangles.push([0, 1, 2].map((k): Vertex => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)]));
  geometry.dispose();
  return triangles;
})();

// Clip a convex face on both sides of a mineral seam. Interpolating at the
// same plane on every facet keeps the pale vein continuous around the rock.
function cutStone(face: Vertex[], distance: (v: Vertex) => number) {
  const low: Vertex[] = [],
    high: Vertex[] = [];
  for (const [i, a] of face.entries()) {
    const b = face[(i + 1) % face.length],
      da = distance(a),
      db = distance(b);
    if (da <= 0) low.push(a);
    if (da >= 0) high.push(a);
    if (da * db < 0) {
      const edge = lerp(a, b, da / (da - db));
      low.push(edge);
      high.push(edge);
    }
  }
  return [low, high];
}

/** An irregular boulder with weathered faces and the odd patch of lichen. */
export function rock3d(
  mesh: Mesh,
  x: number,
  z: number,
  base: number,
  width: number,
  height: number,
  depth: number,
  seed: number,
  color = 0x7a8076,
) {
  const random = rng(seed);
  const turn = random() * Math.PI * 2;
  const cos = Math.cos(turn),
    sin = Math.sin(turn);
  // Displace shared vertices alike, keyed by their position.
  const bumps = new Map<string, number>();
  const bump = (v: Vertex) => {
    const key = v.map((n) => n.toFixed(3)).join();
    let b = bumps.get(key);
    if (b === undefined) {
      b = 0.78 + random() * 0.4;
      bumps.set(key, b);
    }
    return b;
  };
  const place = (v: Vertex): Vertex => {
    const b = bump(v);
    const lx = v[0] * b * width,
      lz = v[2] * b * depth;
    const ly = Math.max(-0.25, v[1] * b) * height;
    return [x + lx * cos - lz * sin, base + ly + 0.25 * height * 0.6, z + lx * sin + lz * cos];
  };
  const seam = ([px, py, pz]: Vertex) =>
    (py - base) / height - 0.43 + (0.52 * ((px - x) * cos + (pz - z) * sin)) / width;
  for (const triangle of icosahedron) {
    const vs = triangle.map(place);
    const up = triangle.reduce((sum, v) => sum + v[1], 0) / 3;
    let c = shade(color, 0.82 + random() * 0.3 + up * 0.08);
    if (up > 0.35 && random() < 0.22) c = blend(c, 0x7b8a4e, 0.55);
    else if (random() < 0.08) c = blend(c, 0xb9b8a6, 0.5);
    const [below, rest] = cutStone(vs, seam);
    const [vein, above] = cutStone(rest, (v) => seam(v) - 0.065);
    if (below.length >= 3) mesh.face(c, below);
    if (vein.length >= 3) mesh.face(blend(c, 0xd4cdb7, 0.57), vein);
    if (above.length >= 3) mesh.face(c, above);
  }
}

/** Up to three stones on the ground, and a fourth on top of a larger pile. */
function stonePile3d(mesh: Mesh, x: number, z: number, floor: number, count: number, seed: number) {
  for (const [i, [dx, dz, r, lift]] of [
    [-0.14, 0.05, 0.19, 0],
    [0.13, 0.09, 0.15, 0],
    [0.04, -0.16, 0.12, 0],
    [-0.11, 0.04, 0.12, 0.078],
  ]
    .slice(0, count)
    .entries())
    rock3d(mesh, x + dx, z + dz, floor + lift, r * 0.8, r * 0.42, r * 0.62, seed + i * 7, 0x8d9387);
}

// --- Trees --------------------------------------------------------------------------------------
/** How much a tree carries: the forest drops to `low` on software WebGL. */
export type TreeDetail = "full" | "low";

/** Bark from a dark, ruddy foot to a paler, greyer crown. `up` runs from 0 to 1. */
function barkTone(bark: number, up: number, random: () => number) {
  return shade(blend(bark, 0x8b8577, up * 0.4), 0.7 + up * 0.22 + random() * 0.26);
}

/** A tapered, ridged trunk from a flared foot to `top`, leaning a little. */
function trunk(
  mesh: Mesh,
  x: number,
  z: number,
  radius: number,
  top: number,
  seed: number,
  bark: number,
  detail: TreeDetail,
) {
  const random = rng(seed);
  const full = detail === "full";
  const sides = full ? 7 : 5;
  const wobble = Array.from({ length: sides }, () => 0.86 + random() * 0.28);
  const lean = (random() - 0.5) * radius * 0.8,
    leanAngle = random() * Math.PI * 2;
  const ring = (up: number, r: number) =>
    Array.from({ length: sides }, (_, i): Vertex => {
      const a = (i * 2 * Math.PI) / sides + seed;
      const shift = lean * up * up;
      return [
        x + Math.cos(a) * r * wobble[i] + Math.cos(leanAngle) * shift,
        up * top,
        z + Math.sin(a) * r * wobble[i] + Math.sin(leanAngle) * shift,
      ];
    });
  const levels: [up: number, r: number][] = full
    ? [
        [0, 1.5],
        [0.07, 1.05],
        [0.45, 0.75],
        [1, 0.3],
      ]
    : [
        [0, 1.4],
        [0.1, 1],
        [1, 0.32],
      ];
  const rings = levels.map(([up, r]) => ring(up, radius * r));
  for (let k = 0; k + 1 < rings.length; k++) {
    const up = (levels[k][0] + levels[k + 1][0]) / 2;
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      mesh.face(barkTone(bark, up, random), [
        rings[k][i],
        rings[k][j],
        rings[k + 1][j],
        rings[k + 1][i],
      ]);
    }
  }
}

const pineGreens = [
  [0x2d5245, 0x386150, 0x44705a, 0x538064, 0x648f6b],
  [0x2f5a4d, 0x3c6957, 0x497961, 0x5a896a, 0x6e9a72],
  [0x31533f, 0x3d6249, 0x4a7153, 0x5b805d, 0x6c8f66],
];
/** Turn `v` about the unit axis `k` by `angle` (Rodrigues). */
function rotateAbout(v: Vertex, k: Vertex, angle: number): Vertex {
  const c = Math.cos(angle),
    s = Math.sin(angle);
  const cross: Vertex = [
    k[1] * v[2] - k[2] * v[1],
    k[2] * v[0] - k[0] * v[2],
    k[0] * v[1] - k[1] * v[0],
  ];
  const dot = k[0] * v[0] + k[1] * v[1] + k[2] * v[2];
  return [0, 1, 2].map((i) => v[i] * c + cross[i] * s + k[i] * dot * (1 - c)) as Vertex;
}
const unit = (v: Vertex): Vertex => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

/**
 * A pine about a tile tall. A bare foot, then whorls of branches: each a thin limb from the
 * trunk carrying crossed needle cards that droop towards the tip, over a darker solid core
 * of sprays so the crown never looks hollow, ending in a leader. `low` keeps the outline
 * with fewer whorls of solid sprays and no cards.
 */
export function pine3d(
  x: number,
  z: number,
  variation: number,
  detail: TreeDetail = "full",
  drawTrunk = true,
) {
  const mesh = new Mesh();
  const full = detail === "full";
  const size = 0.93 + (variation % 5) * 0.045;
  const random = rng(variation + 1);
  if (drawTrunk) trunk(mesh, x, z, 0.07, 1.1 * size, variation, 0x6f4f37, detail);
  const greens = pineGreens[variation % pineGreens.length];
  const green = (index: number, f: number) =>
    shade(greens[Math.max(0, Math.min(4, index))], f + random() * 0.14);
  const turn = variation * 0.7;
  const tiers = full ? 8 : 4;
  let top = 0;
  for (let tier = 0; tier < tiers; tier++) {
    const t = tier / (tiers - 1);
    const base = (0.24 + t * 0.78 + (random() - 0.5) * 0.03) * size;
    const rise = (full ? 0.26 - t * 0.08 : 0.44 - t * 0.23) * size;
    const apex: Vertex = [x, base + rise, z];
    top = Math.max(top, apex[1]);
    const radius = (0.5 - t * 0.36) * (0.92 + random() * 0.16) * size;
    const n = full ? Math.round(10 - t * 5) : Math.round(7 - t * 3);
    const shift = turn + tier * 0.9 + random();
    const shade0 = Math.round(t * 3);
    const centre: Vertex = [x, base + rise * 0.3, z];
    for (let i = 0; i < n; i++) {
      const a = shift + (i * 2 * Math.PI) / n + (random() - 0.5) * 0.35;
      // A ragged edge: most branches near the tier's reach, the odd one long or short.
      const odd = random();
      const reach = radius * (odd < 0.12 ? 1.18 : odd > 0.9 ? 0.74 : 0.86 + random() * 0.2);
      const at = (angle: number, r: number, y: number): Vertex => [
        x + Math.cos(angle) * r,
        y,
        z + Math.sin(angle) * r,
      ];
      const droop = (0.05 + random() * 0.08) * size;
      const tip = at(a, reach, base - droop);
      const index = shade0 + (random() < 0.35 ? 1 : 0);

      // The core: a darker, shorter spray filling the space behind the cards.
      const coreReach = reach * (full ? 0.72 : 1);
      const coreTip = at(a, coreReach, base - droop * 0.6);
      const width = Math.PI / n;
      const side = (da: number): Vertex => at(a + da, coreReach * 0.55, base + rise * 0.35);
      mesh.face(green(full ? index - 1 : index, full ? 0.66 : 0.92), [apex, side(-width), coreTip]);
      mesh.face(green(full ? index - 1 : index, full ? 0.76 : 1.06), [apex, coreTip, side(width)]);

      // Software WebGL pays heavily for cut-out cards, so `low` keeps to the solid sprays.
      if (!full) continue;
      // The branch: from the whorl on the trunk out to the tip, bowing up a little first.
      const root: Vertex = [x, base + rise * 0.45, z];
      const along = (f: number, lift: number): Vertex => {
        const p = lerp(root, tip, f);
        return [p[0], p[1] + lift * Math.sin(f * Math.PI) * size, p[2]];
      };
      limb(mesh, root, along(0.92, 0.02), 0.014 * size, 0x5e4330);
      const dir = unit(add(tip, root, -1));
      const flat: Vertex = [-Math.sin(a), 0, Math.cos(a)];
      const w = reach * 0.62;
      const past: Vertex = add(tip, dir, reach * 0.08);
      const spine: Vertex[] = [
        along(0.12, 0.02),
        along(0.55, 0.04),
        [past[0], past[1] - 0.02 * size, past[2]],
      ];
      const widths = [w * 0.5, w, w * 0.62];
      mesh.card("needles", green(index + 1, 1.3), spine, flat, widths, centre);
      // A crossed card, turned about the branch, gives the bough its thickness.
      const crossed = rotateAbout(flat, dir, 1.2 + (random() - 0.5) * 0.4);
      mesh.card(
        "needles",
        green(index, 1.18),
        spine,
        crossed,
        widths.map((v) => v * 0.72),
        centre,
      );
      // A side spray hangs from midway, down and out.
      const from = along(0.45, 0.03);
      const sa = a + (random() < 0.5 ? -1 : 1) * (0.35 + random() * 0.25);
      const hang = at(sa, reach * 0.95, base - droop - (0.06 + random() * 0.06) * size);
      const hangDir = unit(add(hang, from, -1));
      mesh.card(
        "needles",
        green(index + 1, 1.22),
        [from, lerp(from, hang, 0.55), hang],
        unit([-hangDir[2], 0, hangDir[0]]),
        [w * 0.35, w * 0.6, w * 0.42],
        centre,
      );
    }
  }
  // The leader: a thin spire above the top whorl, tufted with two crossed cards.
  const leader: Vertex = [x, top + 0.14 * size, z];
  for (let i = 0; i < (full ? 3 : 2); i++) {
    const a = turn + (i * 2 * Math.PI) / 3;
    const foot = (da: number): Vertex => [
      x + Math.cos(a + da) * 0.05 * size,
      top - 0.06 * size,
      z + Math.sin(a + da) * 0.05 * size,
    ];
    mesh.face(green(4, 0.9), [foot(0), foot((2 * Math.PI) / 3), leader]);
  }
  for (let k = 0; k < (full ? 2 : 0); k++) {
    const a = turn + (k * Math.PI) / 2;
    mesh.card(
      "needles",
      green(4, 1.25),
      [
        [x, top - 0.12 * size, z],
        [x, leader[1] + 0.03 * size, z],
      ],
      [Math.cos(a), 0, Math.sin(a)],
      [0.16 * size, 0.07 * size],
      [x, top - 0.1 * size, z],
    );
  }
  return mesh;
}

/** A tapered three-sided limb from `from` to `to`, `r` thick at its root. */
function limb(mesh: Mesh, from: Vertex, to: Vertex, r: number, color: number, tipR = 0) {
  const d = add(to, from, -1);
  const length = Math.hypot(d[0], d[1], d[2]);
  // Two directions across the limb.
  const flat = Math.hypot(d[0], d[2]) || 1;
  const across: Vertex = [-d[2] / flat, 0, d[0] / flat];
  const under: Vertex = [
    (d[0] / flat) * (-d[1] / length),
    flat / length,
    (d[2] / flat) * (-d[1] / length),
  ];
  const ring = (centre: Vertex, radius: number) =>
    [0, 1, 2].map((k) => {
      const a = (k * 2 * Math.PI) / 3;
      return add(add(centre, across, Math.cos(a) * radius), under, Math.sin(a) * radius);
    });
  const root = ring(from, r);
  const end = ring(to, tipR);
  for (let k = 0; k < 3; k++) {
    const l = (k + 1) % 3;
    const face = tipR > 0 ? [root[k], root[l], end[l], end[k]] : [root[k], root[l], to];
    mesh.face(shade(color, 0.8 + k * 0.12), face);
  }
}

// An icosahedron of 20 faces, the base of each leaf mass.
const leafBall = (() => {
  const geometry = new THREE.IcosahedronGeometry(1, 0);
  const p = geometry.getAttribute("position");
  const triangles: Vertex[][] = [];
  for (let i = 0; i < p.count; i += 3)
    triangles.push([0, 1, 2].map((k): Vertex => [p.getX(i + k), p.getY(i + k), p.getZ(i + k)]));
  geometry.dispose();
  return triangles;
})();
/**
 * One irregular leaf mass, flatter below. Faces are pale greys and warm or cool whites, so
 * the season's leaf colour shows through, lit from above and shadowed underneath.
 */
function leafMass(
  mesh: Mesh,
  centre: Vertex,
  width: number,
  height: number,
  random: () => number,
  depth: number,
) {
  const bumps = new Map<string, number>();
  const bump = (v: Vertex) => {
    const key = v.map((n) => n.toFixed(3)).join();
    let b = bumps.get(key);
    if (b === undefined) {
      b = 0.64 + random() * 0.7;
      bumps.set(key, b);
    }
    return b;
  };
  const turn = random() * Math.PI;
  const cos = Math.cos(turn),
    sin = Math.sin(turn);
  const place = (v: Vertex): Vertex => {
    const b = bump(v);
    const lx = v[0] * b * width,
      lz = v[2] * b * width;
    const ly = (v[1] < 0 ? v[1] * 0.55 : v[1]) * b * height;
    return [centre[0] + lx * cos - lz * sin, centre[1] + ly, centre[2] + lx * sin + lz * cos];
  };
  for (const triangle of leafBall) {
    const up = triangle.reduce((sum, v) => sum + v[1], 0) / 3;
    const light = 0.8 + up * 0.22 - depth * 0.12 + random() * 0.1;
    const hue = random();
    const tone = hue < 0.2 ? 0xf2f6d8 : hue > 0.85 ? 0xdde8ea : 0xffffff;
    mesh.face(shade(tone, light), triangle.map(place));
  }
}

/**
 * Leaf cards bursting from a leaf mass: each a cluster of the atlas's leaves, turned at
 * random about its own line out from the mass, so the crown's edge is all leaves.
 */
function leafCards(
  crown: Mesh,
  centre: Vertex,
  size: number,
  count: number,
  random: () => number,
  middle: Vertex,
) {
  for (let k = 0; k < count; k++) {
    // Outwards from the mass, more to the sides and top than underneath.
    const a = random() * Math.PI * 2,
      up = random() * 1.5 - 0.45;
    const dir = unit([Math.cos(a), up, Math.sin(a)]);
    const across = rotateAbout(unit([-dir[2], 0, dir[0]]), dir, (random() - 0.5) * 2.4);
    const from = add(centre, dir, size * 0.15),
      to = add(centre, dir, size * (1.6 + random() * 0.5));
    const tone = shade(random() < 0.25 ? 0xf2f6d8 : 0xffffff, 1.05 + random() * 0.3);
    crown.card("leaves", tone, [from, to], across, [size * 1.5, size * 2], middle);
  }
}

/**
 * A broadleaf tree for the surrounding forest. The wood is a trunk that forks into limbs
 * and twigs, bare in winter; the crown is apart, a cluster of leaf masses over the limbs.
 */
export function broadleaf(seed: number, detail: TreeDetail = "full") {
  const random = rng(seed);
  const full = detail === "full";
  const wood = new Mesh();
  const crown = new Mesh();
  const height = 0.95 + random() * 0.3;
  const middle: Vertex = [0, height * 0.85, 0];
  // Each leaf mass is the crown's shaded inner volume, with leaf cards bursting from it.
  const mass = (centre: Vertex, width: number, h: number, r: () => number, depth: number) => {
    if (!full) {
      // Break up the distant outline with a few sprays around a smaller solid core.
      leafMass(crown, centre, width * 0.74, h * 0.74, r, depth + 1);
      leafCards(crown, centre, width, 5, r, middle);
      return;
    }
    leafMass(crown, centre, width * 0.62, h * 0.62, r, depth + 2);
    leafCards(crown, centre, width, 11, r, middle);
  };
  const bark = 0x857a6c;
  trunk(wood, 0, 0, 0.06, height * 0.86, seed, bark, detail);
  const limbs = full ? 5 : 4;
  const turn = random() * Math.PI * 2;
  for (let b = 0; b < limbs; b++) {
    const a = turn + (b * 2 * Math.PI) / limbs + (random() - 0.5) * 0.6;
    const up = 0.4 + (b / limbs) * 0.3 + random() * 0.06;
    const reach = 0.2 + random() * 0.12;
    const from: Vertex = [0, height * up, 0];
    const to: Vertex = [
      Math.cos(a) * reach,
      height * (0.72 + random() * 0.16),
      Math.sin(a) * reach,
    ];
    limb(wood, from, to, 0.026, shade(bark, 0.9), 0.009);
    // Twigs fork from the end of each limb.
    for (let k = 0; k < (full ? 3 : 1); k++) {
      const ta = a + (k - (full ? 1 : 0)) * 0.55 + (random() - 0.5) * 0.3;
      const twig: Vertex = [
        to[0] + Math.cos(ta) * 0.13,
        to[1] + 0.08 + random() * 0.08,
        to[2] + Math.sin(ta) * 0.13,
      ];
      limb(wood, to, twig, 0.009, shade(bark, 0.82));
      // Fine twigs fan from each twig's end, the tracery a bare winter crown shows.
      if (full)
        for (let f = 0; f < 3; f++) {
          const fa = ta + (f - 1) * 0.7 + (random() - 0.5) * 0.4;
          const fine: Vertex = [
            twig[0] + Math.cos(fa) * (0.06 + random() * 0.04),
            twig[1] + 0.04 + random() * 0.06,
            twig[2] + Math.sin(fa) * (0.06 + random() * 0.04),
          ];
          limb(wood, twig, fine, 0.004, shade(bark, 0.78));
        }
      // In full detail a smaller mass hangs on the first twig, breaking up the outline.
      if (full && k === 0) {
        const s = 0.11 + random() * 0.04;
        mass([twig[0] * 1.1, twig[1], twig[2] * 1.1], s, s * 0.8, random, 0);
      }
    }
    const size = 0.16 + random() * 0.06;
    mass([to[0] * 1.15, to[1] + 0.08, to[2] * 1.15], size, size * 0.78, random, 0);
  }
  // A mass at the top and, in full detail, lower ones between the limbs for a ragged hem.
  mass([0, height * 0.98, 0], 0.24, 0.2, random, 0);
  if (full)
    for (let k = 0; k < 2; k++) {
      const a = turn + Math.PI / limbs + k * Math.PI + (random() - 0.5) * 0.5;
      mass(
        [Math.cos(a) * 0.2, height * (0.7 + random() * 0.08), Math.sin(a) * 0.2],
        0.17,
        0.13,
        random,
        1,
      );
    }
  return { wood, crown };
}

// --- Stumps and plots -------------------------------------------------------------------------
function stump3d(mesh: Mesh, x: number, z: number, seed: number) {
  const random = rng(seed);
  const sides = 12,
    height = 0.21;
  const ring = (y: number, r: number, wobble: number[]) =>
    Array.from({ length: sides }, (_, i): Vertex => {
      const a = (i * 2 * Math.PI) / sides;
      return [x + Math.cos(a) * r * wobble[i], y, z + Math.sin(a) * r * wobble[i]];
    });
  const wobble = Array.from({ length: sides }, () => 0.92 + random() * 0.14);
  // The cut is a little slanted, as an axe leaves it.
  const slant = (v: Vertex): Vertex => [v[0], v[1] + (v[0] - x) * 0.08, v[2]];
  const rings = [
    ring(0, 0.21, wobble),
    ring(0.05, 0.165, wobble),
    ring(height, 0.15, wobble).map(slant),
  ];
  for (let k = 0; k + 1 < rings.length; k++)
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      mesh.face(shade(0x7a5a3d, i % 2 ? 0.78 + random() * 0.15 : 1 + random() * 0.15), [
        rings[k][i],
        rings[k][j],
        rings[k + 1][j],
        rings[k + 1][i],
      ]);
    }
  const top = rings[2];
  endCap(mesh, top, slant([x, height, z]));
  // Roots reach out into the ground.
  for (let r = 0; r < 4; r++) {
    const a = (r * Math.PI) / 2 + random() * 0.8;
    const out: Vertex = [x + Math.cos(a) * 0.32, 0, z + Math.sin(a) * 0.32];
    const l: Vertex = [x + Math.cos(a - 0.35) * 0.17, 0, z + Math.sin(a - 0.35) * 0.17];
    const rr: Vertex = [x + Math.cos(a + 0.35) * 0.17, 0, z + Math.sin(a + 0.35) * 0.17];
    const up: Vertex = [x + Math.cos(a) * 0.17, 0.08, z + Math.sin(a) * 0.17];
    mesh.face(0x6b4e35, [l, up, out]);
    mesh.face(0x76573a, [up, rr, out]);
  }
}

/**
 * A felled pine before limbing and bucking: the stem lies east from its stump, the way the tree
 * tips, with a few branch stubs still on it. One long log keeps it cheap.
 */
function felledStem3d(mesh: Mesh, x: number, z: number, seed: number) {
  const random = rng(seed);
  log3d(mesh, x + 0.2, z - 0.07, 0, 0.76, 0.075, true, seed);
  for (let b = 0; b < 3; b++) {
    const along = x + 0.4 + b * 0.18 + random() * 0.05;
    log3d(mesh, along, b % 2 ? z - 0.04 : z - 0.24, 0.05, 0.14, 0.018, false, seed + b + 1);
  }
}

function wateringCan(mesh: Mesh, x: number, z: number, floor: number) {
  waterPail(mesh, x, z, floor);
  mesh.face(0x607773, [
    [x + 0.05, floor + 0.03, z],
    [x + 0.16, floor + 0.14, z],
    [x + 0.14, floor + 0.15, z],
    [x + 0.05, floor + 0.07, z],
  ]);
}

function waterPail(mesh: Mesh, x: number, z: number, floor: number) {
  const rim = floor + 0.11;
  for (let i = 0; i < 10; i++) {
    const edge = (j: number, radius: number, y: number): Vertex => {
      const angle = (j * Math.PI) / 5;
      return [x + Math.cos(angle) * radius, y, z + Math.sin(angle) * radius];
    };
    mesh.face(shade(0x946e49, 0.85 + (i % 3) * 0.12), [
      edge(i, 0.057, floor),
      edge(i + 1, 0.057, floor),
      edge(i + 1, 0.073, rim),
      edge(i, 0.073, rim),
    ]);
  }
  for (const [lift, radius] of [
    [0.017, 0.061],
    [0.086, 0.071],
  ]) {
    mesh.round(0x575950, x, z, floor + lift, radius, radius + 0.002, 0.009, 10);
  }
  mesh.round(0x427882, x, z, rim - 0.012, 0.07, 0.071, 0.002, 10);
  mesh.face(0x93bdba, [
    [x - 0.04, rim - 0.009, z],
    [x, rim - 0.009, z + 0.009],
    [x + 0.029, rim - 0.009, z + 0.005],
    [x, rim - 0.009, z + 0.016],
  ]);
  // The bail arches clear of the water.
  for (let i = 0; i < 8; i++) {
    const arc = (j: number, r: number): Vertex => [
      x + Math.cos((j * Math.PI) / 8) * r,
      rim - 0.014 + Math.sin((j * Math.PI) / 8) * r,
      z,
    ];
    mesh.face(0x555951, [arc(i, 0.074), arc(i + 1, 0.074), arc(i + 1, 0.067), arc(i, 0.067)]);
  }
}

function foodBasket(mesh: Mesh, x: number, z: number, floor: number) {
  // Stagger the light and dark reeds between courses, then bind the lip with a thicker coil.
  const sides = 16;
  const rim = 0.139;
  for (let row = 0; row < 5; row++) {
    const radius = 0.09 + row * 0.01;
    const at = (i: number, r: number, height: number): Vertex => {
      const angle = (i * 2 * Math.PI) / sides;
      return [x + r * Math.cos(angle), floor + height, z + r * Math.sin(angle)];
    };
    const base = row * 0.018;
    for (let i = 0; i < sides; i++) {
      mesh.face((row + i) % 2 ? 0xac7540 : 0xd59b59, [
        at(i, radius, base),
        at(i + 1, radius, base),
        at(i + 1, radius + 0.009, base + 0.018),
        at(i, radius + 0.009, base + 0.018),
      ]);
    }
  }
  mesh.round(0xe0b16c, x, z, floor + 0.09, rim, rim, 0.01, sides);
  mesh.round(0x553a29, x, z, floor + 0.1, rim - 0.012, rim - 0.012, 0.001, sides);

  // A ribbed golden squash opposite a pair of purple-topped turnips.
  const sx = x - 0.053;
  for (let i = 0; i < 7; i++) {
    const angle = (i * 2 * Math.PI) / 7;
    const cx = sx + Math.cos(angle) * 0.024,
      cz = z + Math.sin(angle) * 0.024;
    mesh.round(0xe69429, cx, cz, floor + 0.098, 0.03, 0.04, 0.034, 7);
    mesh.round(0xf3af38, cx, cz, floor + 0.132, 0.04, 0.019, 0.034, 7);
  }
  mesh.round(0x62633a, sx, z, floor + 0.148, 0.014, 0.009, 0.038, 6);
  for (const dz of [-0.043, 0.045]) {
    const cx = x + 0.054,
      cz = z + dz;
    mesh.round(0xf4dfbc, cx, cz, floor + 0.094, 0.024, 0.045, 0.037);
    mesh.round(0xa34d75, cx, cz, floor + 0.131, 0.045, 0.024, 0.022);
    for (const direction of [-1, 1]) {
      mesh.face(direction > 0 ? 0x669c39 : 0x467830, [
        [cx, floor + 0.152, cz],
        [cx + direction * 0.013, floor + 0.185, cz - 0.014],
        [cx + direction * 0.046, floor + 0.21, cz],
        [cx + direction * 0.016, floor + 0.181, cz + 0.017],
      ]);
    }
  }

  // The arched handle leaves an opening above the vegetables.
  const handle = (i: number, radius: number): Vertex => {
    const angle = (i * Math.PI) / 12;
    return [x + Math.cos(angle) * radius, floor + 0.095 + Math.sin(angle) * radius * 1.15, z];
  };
  for (let i = 0; i < 12; i++) {
    mesh.face(i % 2 ? 0xc18c4e : 0xd09e60, [
      handle(i, rim),
      handle(i + 1, rim),
      handle(i + 1, rim - 0.016),
      handle(i, rim - 0.016),
    ]);
  }
}

function pelt(mesh: Mesh, x: number, z: number, floor: number) {
  // Spread hide with four feet, a darker ridge and a pale tail tip.
  for (const side of [-1, 1]) {
    for (const end of [-1, 1])
      mesh.round(0xb76432, x + side * 0.085, z + end * 0.075, floor, 0.042, 0.023, 0.045, 7);
  }
  mesh.round(0xe3a45c, x, z, floor, 0.095, 0.066, 0.038, 10);
  mesh.round(0xa34c25, x, z, floor + 0.037, 0.067, 0.034, 0.027, 9);
  mesh.round(0x593020, x, z, floor + 0.063, 0.034, 0.009, 0.009, 8);
  mesh.round(0xb76432, x, z + 0.112, floor, 0.042, 0.029, 0.037, 8);
  mesh.round(0xffdfac, x, z + 0.154, floor, 0.029, 0.006, 0.025, 7);
}

/** The ground objects of one plot: stump, felled stem, stock, raw rock and any site. */
export function plotModel3d(
  plot: Plot,
  x: number,
  z: number,
  floor: number,
  seed: number,
  drawLogs = true,
  drawTimber = true,
) {
  const mesh = new Mesh();
  if (drawTimber && (plot.timber === "Stump" || plot.timber === "Felled"))
    stump3d(mesh, x, z, seed);
  if (drawTimber && plot.timber === "Felled") felledStem3d(mesh, x, z, seed * 29);
  if (drawLogs) logPile3d(mesh, x, z, floor, plot.stock.logs, seed * 13);
  firewood3d(mesh, x, z, floor, plot.stock.firewood, seed * 17);
  if (plot.rawStone) {
    const size = plot.rawStone > 2 ? 0.41 : 0.31;
    rock3d(mesh, x, z, floor - 0.02, size * 0.85, size * 0.75, size * 0.7, seed * 19);
  }
  // Keep masonry behind the two wood stacks on mixed storage plots.
  if (plot.stock.stone) stonePile3d(mesh, x, z - 0.2, floor, plot.stock.stone, seed * 23);
  if (plot.stock.wateringCan) wateringCan(mesh, x + 0.2, z + 0.3, floor);
  if (plot.stock.water) waterPail(mesh, x - 0.3, z + 0.3, floor);
  if (plot.stock.food) foodBasket(mesh, x - 0.075, z + 0.31, floor);
  if (plot.stock.fur) pelt(mesh, x + 0.16, z + 0.33, floor);
  return siteModel3d(plot.site, x, z, seed, mesh);
}

// --- Roofs ------------------------------------------------------------------------------------
/**
 * A gabled roof of overlapping shingles, its ridge along z at the middle of `width`.
 * Each shingle lifts at its butt, so the courses cast a line of shade.
 */
export function shingleRoof(
  mesh: Mesh,
  x: number,
  z: number,
  width: number,
  depth: number,
  eaves: number,
  rise: number,
  color: number,
  seed: number,
  shingle = 0.1,
  progress = 1,
  visibleDepth = depth,
) {
  if (progress <= 0) return;
  const random = rng(seed);
  const half = width / 2;
  const slope = Math.hypot(half, rise);
  const courses = Math.max(2, Math.round(slope / shingle));
  const exposure = slope / courses;
  for (const side of [-1, 1]) {
    // From the eave (s = 0) up to the ridge (s = slope).
    const eave = side < 0 ? x : x + width;
    const inward = (half / slope) * -side,
      upward = rise / slope;
    // The outward normal of this slope.
    const normal: Vertex = [(rise / slope) * side, half / slope, 0];
    const at = (s: number, along: number, lift: number): Vertex => [
      eave + inward * s + normal[0] * lift,
      eaves + upward * s + normal[1] * lift,
      z + along,
    ];
    for (let c = 0; c < courses; c++) {
      // Lay each course from the rear toward the front before starting the one above.
      const laid = Math.min(visibleDepth, depth * (progress * courses - c));
      const s0 = c * exposure,
        s1 = Math.min(slope, s0 + exposure * 1.45);
      let along = c % 2 ? -0.04 * random() - 0.02 : 0;
      while (along < depth) {
        const w = Math.min(depth - Math.max(0, along), 0.07 + random() * 0.06);
        const a0 = Math.max(0, along),
          a1 = Math.max(0, along) + w;
        along = a1 + 0.004;
        if (a1 - a0 < 0.015) continue;
        const thick = 0.014;
        const tone = shade(color, 0.78 + random() * 0.38);
        if (a0 >= laid) continue;
        const end = Math.min(a1, laid);
        const lowLeft = at(s0, a0, thick),
          lowRight = at(s0, end, thick);
        mesh.face(tone, [lowLeft, lowRight, at(s1, end, 0), at(s1, a0, 0)]);
        mesh.face(shade(tone, 0.6), [at(s0, a0, 0), at(s0, end, 0), lowRight, lowLeft]);
      }
    }
  }
  // A split-board ridge cap.
  if (progress < 1) return;
  const peak = eaves + rise;
  for (const side of [-1, 1])
    mesh.face(shade(color, 0.7), [
      [x + half, peak + 0.035, z - 0.02],
      [x + half, peak + 0.035, z + visibleDepth + 0.02],
      [x + half + side * 0.08, peak - 0.01, z + visibleDepth + 0.02],
      [x + half + side * 0.08, peak - 0.01, z - 0.02],
    ]);
}

/** Horizontal boards closing a gable triangle at depth `z`, inset from the roof edge. */
function gable(
  mesh: Mesh,
  x: number,
  z: number,
  width: number,
  eaves: number,
  rise: number,
  seed: number,
) {
  const random = rng(seed);
  const rows = 6;
  for (let i = 0; i < rows; i++) {
    const y0 = eaves + (rise * i) / rows,
      y1 = eaves + (rise * (i + 1)) / rows - 0.008;
    const w0 = (width / 2) * (1 - i / rows),
      w1 = (width / 2) * (1 - (i + 1) / rows);
    const mid = x + width / 2;
    mesh.face(shade(0x8f6a46, 0.8 + random() * 0.3), [
      [mid - w0, y0, z],
      [mid + w0, y0, z],
      [mid + w1, y1, z],
      [mid - w1, y1, z],
    ]);
  }
}

// --- Outbuildings and gardens ---------------------------------------------------------------
function gardenBed(
  mesh: Mesh,
  site: Extract<Plot["site"], { kind: "Garden" }>,
  x: number,
  z: number,
  seed: number,
) {
  const random = rng(seed);
  const soil = site.crop?.watered || site.crop?.moist ? 0x4b3524 : 0x6d4f33;
  // Scale the plant model by its progress towards harvest.
  const days = site.crop ? drawnDays(site.crop) : 0;
  // A raised bed of planks around tilled soil.
  mesh.box(soil, x - 0.4, z - 0.36, 0, 0.8, 0.72, 0.06);
  for (const [bx, bz, bw, bd] of [
    [-0.44, -0.4, 0.88, 0.04],
    [-0.44, 0.36, 0.88, 0.04],
    [-0.44, -0.36, 0.04, 0.72],
    [0.4, -0.36, 0.04, 0.72],
  ])
    mesh.box(shade(0x9a744c, 0.85 + random() * 0.25), x + bx, z + bz, 0, bw, bd, 0.085);
  for (const dx of [-0.4, 0.4]) {
    for (const dz of [-0.36, 0.36]) {
      mesh.round(0x755338, x + dx, z + dz, 0, 0.031, 0.032, 0.123, 6);
      mesh.round(0xc39561, x + dx, z + dz, 0.123, 0.032, 0.027, 0.005, 6);
    }
  }
  for (const row of [-0.24, 0, 0.24]) {
    // A ridged furrow.
    mesh.face(shade(soil, 1.15), [
      [x - 0.38, 0.06, z + row - 0.07],
      [x + 0.38, 0.06, z + row - 0.07],
      [x + 0.38, 0.095, z + row],
      [x - 0.38, 0.095, z + row],
    ]);
    mesh.face(shade(soil, 0.85), [
      [x - 0.38, 0.095, z + row],
      [x + 0.38, 0.095, z + row],
      [x + 0.38, 0.06, z + row + 0.07],
      [x - 0.38, 0.06, z + row + 0.07],
    ]);
    if (!site.crop) continue;
    const squash = site.crop.variety === "squash";
    for (const col of [-0.24, 0, 0.24]) {
      const size = 0.045 + days * (squash ? 0.012 : 0.017);
      const cx = x + col + (random() - 0.5) * 0.03,
        cz = z + row + (random() - 0.5) * 0.03;
      const leaves = squash ? 5 : 7;
      for (let leaf = 0; leaf < leaves; leaf++) {
        const a = (leaf * 2 * Math.PI) / leaves + random() * 0.5,
          reach = size * (squash ? 1.9 : 1.5) * (0.8 + random() * 0.4);
        const dx = Math.cos(a) * reach,
          dz = Math.sin(a) * reach;
        const lift = squash ? 0.04 + size * 0.4 : 0.06 + size * 1.2;
        const green = leaf % 2 ? 0x6f9444 : 0x527a39;
        const root: Vertex = [cx, 0.1, cz];
        const tip: Vertex = [cx + dx, 0.1 + lift * 0.7, cz + dz];
        const fold: Vertex = [cx + dx * 0.52, 0.1 + lift * 1.14, cz + dz * 0.52];
        for (const side of [-1, 1]) {
          const edge: Vertex = [
            cx + dx * 0.5 + side * dz * 0.35,
            0.1 + lift * 0.83,
            cz + dz * 0.5 - side * dx * 0.35,
          ];
          const tone = shade(green, side < 0 ? 0.92 : 1.13);
          mesh.face(tone, [root, edge, fold]);
          mesh.face(tone, [fold, edge, tip]);
        }
      }
      if (squash && days >= 2) {
        const r = 0.02 + days * 0.012;
        mesh.round(0xd88a2c, cx + 0.05, cz + 0.04, 0.09, r, r * 0.8, r * 1.1, 8, 0);
        mesh.round(0x68743c, cx + 0.05, cz + 0.04, 0.09 + r * 1.1, r * 0.23, r * 0.13, 0.018, 5);
      } else if (!squash && days >= 1) mesh.round(0xe6d8c6, cx, cz, 0.085, 0.025, 0.02, 0.03, 6, 0);
    }
  }
}

function stoneRing(
  mesh: Mesh,
  x: number,
  z: number,
  radius: number,
  courses: number,
  seed: number,
) {
  const random = rng(seed);
  const n = 12;
  for (let c = 0; c < courses; c++)
    for (let i = 0; i < n; i++) {
      const a0 = ((i + (c % 2) * 0.5) * 2 * Math.PI) / n,
        a1 = a0 + (2 * Math.PI) / n - 0.05;
      const y0 = c * 0.1,
        y1 = y0 + 0.095;
      const ring = (a: number, r: number, y: number): Vertex => [
        x + Math.cos(a) * r,
        y,
        z + Math.sin(a) * r,
      ];
      const out = radius,
        inner = radius - 0.09;
      const tone = shade(0x8f9284, 0.78 + random() * 0.35);
      mesh.face(tone, [ring(a0, out, y0), ring(a1, out, y0), ring(a1, out, y1), ring(a0, out, y1)]);
      mesh.face(shade(tone, 1.08), [
        ring(a0, out, y1),
        ring(a1, out, y1),
        ring(a1, inner, y1),
        ring(a0, inner, y1),
      ]);
      mesh.face(shade(tone, 0.7), [
        ring(a0, inner, y0),
        ring(a1, inner, y0),
        ring(a1, inner, y1),
        ring(a0, inner, y1),
      ]);
    }
}

function plankWalls(
  mesh: Mesh,
  x: number,
  z: number,
  w: number,
  d: number,
  height: number,
  seed: number,
) {
  const random = rng(seed);
  const board = 0.07;
  const run = (x0: number, z0: number, length: number, alongX: boolean) => {
    for (let at = 0; at < length - 0.005; at += board) {
      const bw = Math.min(board - 0.006, length - at);
      mesh.box(
        shade(0xae8558, 0.78 + random() * 0.34),
        alongX ? x0 + at : x0,
        alongX ? z0 : z0 + at,
        0,
        alongX ? bw : 0.03,
        alongX ? 0.03 : bw,
        height + (random() - 0.5) * 0.02,
      );
    }
  };
  run(x, z, w, true);
  run(x, z + d - 0.03, w, true);
  run(x, z + 0.03, d - 0.06, false);
  run(x + w - 0.03, z + 0.03, d - 0.06, false);
}

export function siteModel3d(
  site: Plot["site"],
  x: number,
  z: number,
  seed: number,
  mesh = new Mesh(),
) {
  if (site && site.kind !== "Garden" && !site.complete && site.delivered) {
    if (plans[site.kind].material === "logs")
      logPile3d(mesh, x - 0.04, z - 0.12, 0, site.delivered, seed);
    else stonePile3d(mesh, x, z + 0.1, 0, Math.min(3, site.delivered), seed);
  }
  if (site?.kind === "Garden") gardenBed(mesh, site, x, z, seed);
  if (site?.kind === "Well" && site.complete) {
    stoneRing(mesh, x, z, 0.33, 3, seed);
    mesh.round(0x2f4a4b, x, z, 0.2, 0.25, 0.25, 0.005, 12);
    for (const dx of [-0.29, 0.22]) mesh.box(0x795839, x + dx, z - 0.04, 0.29, 0.07, 0.08, 0.5);
    log3d(mesh, x - 0.33, z - 0.03, 0.56, 0.73, 0.05, true, seed);
    mesh.box(0xc6aa76, x + 0.03, z + 0.0, 0.27, 0.012, 0.012, 0.32);
    mesh.round(0x86613f, x + 0.03, z + 0.01, 0.2, 0.07, 0.085, 0.1, 10, 0);
    mesh.round(0x504a3e, x + 0.03, z + 0.01, 0.3, 0.085, 0.085, 0.015, 10);
    mesh.box(0x6c4e34, x + 0.4, z, 0.58, 0.045, 0.05, 0.14);
    shingleRoof(mesh, x - 0.42, z - 0.3, 0.84, 0.6, 0.78, 0.2, 0x7f5f45, seed, 0.06);
  }
  if (site?.kind === "Covered woodpile" && site.complete) {
    mesh.box(0x805b40, x - 0.36, z - 0.24, 0, 0.72, 0.48, 0.05);
    for (const dx of [-0.34, 0.28])
      for (const dz of [-0.22, 0.16]) mesh.box(0x816347, x + dx, z + dz, 0.05, 0.06, 0.06, 0.45);
    for (let i = 0; i < Math.min(12, site.stored); i++)
      billet(
        mesh,
        x - 0.18 + (i % 4) * 0.12,
        z - 0.2 + 0.014 * Math.sin(i * 7),
        0.05 + Math.floor(i / 4) * 0.098,
        0.38,
        0.106,
        seed + i,
      );
    shingleRoof(mesh, x - 0.43, z - 0.31, 0.86, 0.63, 0.48, 0.15, 0x86634a, seed, 0.07);
  }
  if (site?.kind === "Pantry" && site.complete) {
    plankWalls(mesh, x - 0.31, z - 0.29, 0.62, 0.58, 0.43, seed);
    mesh.box(0x5c4938, x - 0.09, z + 0.29, 0, 0.18, 0.02, 0.34);
    mesh.box(0x2f2a24, x + 0.05, z + 0.312, 0.17, 0.02, 0.01, 0.02);
    gable(mesh, x - 0.31, z - 0.29, 0.62, 0.43, 0.24, seed);
    gable(mesh, x - 0.31, z + 0.29, 0.62, 0.43, 0.24, seed + 1);
    shingleRoof(mesh, x - 0.38, z - 0.36, 0.76, 0.72, 0.42, 0.26, 0x79604d, seed, 0.07);
    if (site.stored) mesh.round(0xc5a46c, x - 0.22, z + 0.37, 0, 0.09, 0.06, 0.12, 7);
  }
  return mesh;
}

// --- The cabin --------------------------------------------------------------------------------
/** Materials delivered to a cabin but not yet built into a stage, beside its door. */
export function cabinPiles3d(cabin: Cabin) {
  const mesh = new Mesh();
  const seed = cabin.origin.x * 31 + cabin.origin.y * 7;
  const [lx, , lz] = pileSpot(cabin, "logs");
  const [sx, , sz] = pileSpot(cabin, "stone");
  const south = cabin.facing === "south";
  if (south) logPile3d(mesh, lx, lz, 0, cabin.unused("logs"), seed, true);
  else logPile3d(mesh, lx - 0.15, lz - 0.16, 0, cabin.unused("logs"), seed, false);
  stonePile3d(mesh, sx, sz, 0, cabin.unused("stone"), seed);
  return mesh;
}

const floorPlanks = 14;
const foundationPieces = 6 + 4 + floorPlanks; // Footing stones, sill logs and floorboards.

/** Fraction of the named stage already built, including work restored from a save. */
function stageFraction(cabin: Cabin, stage: number) {
  if (stage !== cabin.stage) return Number(stage < cabin.stage);
  return cabin.worked / cabin.stages[stage].minutes;
}

const fraction = (amount: number) => Math.max(0, Math.min(1, amount));

/** Show the first stone as soon as work starts and the last board when the stage finishes. */
export function builtFoundationPieces(cabin: Cabin) {
  if (cabin.stage > 0) return foundationPieces;
  if (!cabin.worked) return 0;
  return Math.max(1, Math.floor((foundationPieces * cabin.worked) / cabin.stages[0].minutes));
}

/**
 * The cabin as built so far: footings, sills and floor, notched log walls with daubed
 * joints, a shingled roof with log gables, a plank door, a paned window and a stone
 * chimney. With `inside`, the walls drop away so the room shows.
 */
export function cabinModel3d(cabin: Cabin, inside: boolean) {
  const mesh = new Mesh();
  mesh.place = cabinPlace(cabin);
  const seed = cabin.origin.x * 37 + cabin.origin.y * 11;
  const random = rng(seed);
  const x = cabin.origin.x + 0.12,
    z = cabin.origin.y + 0.13;
  const w = footprint.width - 0.24,
    d = footprint.height - 0.26;
  const floor = 0.12;
  let pieces = builtFoundationPieces(cabin);
  for (const dx of [0, w / 2 - 0.12, w - 0.24])
    for (const dz of [0, d - 0.24]) {
      if (pieces-- <= 0) return mesh;
      rock3d(
        mesh,
        x + dx + 0.12,
        z + dz + 0.12,
        -0.03,
        0.15,
        0.1,
        0.14,
        seed + dx * 10 + dz * 3,
        0x9d9888,
      );
    }
  for (const [i, sillZ] of [z + 0.07, z + d - 0.07].entries()) {
    if (pieces-- <= 0) return mesh;
    log3d(mesh, x - 0.04, sillZ, 0.04, w + 0.08, 0.04, true, seed + 1 + i);
  }
  for (const [i, sillX] of [x + 0.075, x + w - 0.075].entries()) {
    if (pieces-- <= 0) return mesh;
    log3d(mesh, sillX, z, 0.04, d, 0.04, false, seed + 3 + i);
  }
  for (let i = 0; i < pieces; i++)
    mesh.box(
      shade(0xb88755, 0.84 + random() * 0.3),
      x + (i * w) / floorPlanks,
      z + 0.05,
      0.08,
      w / floorPlanks - 0.01,
      d - 0.1,
      floor - 0.08 + random() * 0.006,
    );
  const walls = stageFraction(cabin, 1);
  if (!walls) return mesh;

  // Logs on the long walls and the short walls sit half a log apart, crossing at the
  // corners in notches with their ends standing proud.
  const r = 0.054,
    step = 0.108,
    proud = 0.07;
  const doorFrom = x + w * 0.39,
    doorTo = x + w * 0.61,
    windowFrom = x + 0.28,
    windowTo = x + 0.65;
  const door = { from: doorFrom, to: doorTo, low: floor, high: floor + 7 * step };
  const pane = { from: windowFrom, to: windowTo, low: floor + 2 * step, high: floor + 6 * step };
  const openings = [door, pane];
  // In cutaway the wall nearest the camera drops to the sill and the side walls to knee height.
  const limit = { rear: 0.805, side: inside ? 0.29 : 0.805, front: inside ? 0.085 : 0.805 };
  const below = (base: number, height: number) => base + r < floor + height;
  const bark = 0x86623f;
  // Lay the rear, front and two ends of each of seven courses in order.
  const wallLength = (course: number, side: number) => fraction(walls * 28 - (course * 4 + side));
  const longWall = (zc: number, height: number, front: boolean) => {
    for (let k = 0; k < 7; k++) {
      const base = floor + k * step;
      if (!below(base, height)) break;
      let start = x - proud;
      const laid = wallLength(k, front ? 1 : 0);
      if (!laid) break;
      const end = start + (w + 2 * proud) * laid;
      const cuts = front
        ? openings.filter((o) => base + 2 * r - o.low > 0.02 && o.high - base > 0.02)
        : [];
      for (const cut of [...cuts.sort((a, b) => a.from - b.from), { from: x + w + proud, to: 0 }]) {
        const length = Math.min(cut.from, end) - start;
        if (length > 0.04)
          log3d(
            mesh,
            start,
            zc,
            base,
            length,
            r,
            true,
            seed + k * 5 + start * 3,
            [true, true],
            bark,
          );
        start = Math.max(start, cut.to);
      }
    }
  };
  const shortWall = (xc: number, height: number, side: number) => {
    for (let k = 0; k < 7; k++) {
      const base = floor + step / 2 + k * step;
      const laid = wallLength(k, 2 + side);
      if (!laid || !below(base, height)) break;
      log3d(
        mesh,
        xc,
        z - proud,
        base,
        (d + 2 * proud) * laid,
        r,
        false,
        seed + k * 7 + xc,
        [true, true],
        bark,
      );
    }
  };
  const rearZ = z + 0.075,
    frontZ = z + d - 0.075;
  const firstLog = mesh.raw.length;
  longWall(rearZ, limit.rear, false);
  longWall(frontZ, limit.front, true);
  shortWall(x + 0.075, limit.side, 0);
  shortWall(x + w - 0.075, limit.side, 1);
  // Follow the taper of the hewn faces with narrow, broken checks. Work in placed
  // coordinates so an east-facing wall carries its grain around with it.
  const checks = rng(seed + 71);
  for (const { vertices, color } of mesh.raw.slice(firstLog)) {
    if (vertices.length !== 4 || checks() < 0.52) continue;
    const [a, b, c, d] = vertices;
    const along = checks() * 0.67;
    const across = 0.18 + checks() * 0.58;
    const normal = new THREE.Vector3(...d)
      .sub(new THREE.Vector3(...a))
      .cross(new THREE.Vector3(...b).sub(new THREE.Vector3(...a)))
      .normalize()
      .toArray();
    const point = (t: number, u: number): Vertex =>
      add(lerp(lerp(a, d, t), lerp(b, c, t), u), normal, 0.0015);
    mesh.raw.push({
      color: shade(color, 0.48),
      vertices: [
        point(along, across),
        point(along + 0.09, across + 0.12),
        point(along + 0.31, across - 0.04),
      ],
    });
  }
  // Seat the jambs against the cut log ends as each course reaches the opening.
  if (!inside) {
    for (const jamb of [doorFrom, doorTo]) {
      let height = 0;
      for (let k = 0; k < 7; k++)
        if (x - proud + (w + 2 * proud) * wallLength(k, 1) >= jamb) height += step;
      if (height) mesh.box(0x684831, jamb - 0.044, frontZ - 0.066, floor, 0.088, 0.142, height);
    }
  }
  if (walls === 1) {
    // Tie the walls together under the rafters. Keep the entrance clear in cutaway.
    for (const centre of inside ? [rearZ] : [rearZ, frontZ]) {
      mesh.box(0x725336, x - 0.035, centre - 0.066, door.high, w + 0.07, 0.132, 0.1);
      if (centre === frontZ)
        for (const jamb of [doorFrom, doorTo])
          mesh.box(0xb18a57, jamb - 0.012, centre + 0.065, door.high + 0.04, 0.024, 0.012, 0.024);
    }
  }
  const sealing = stageFraction(cabin, 3);
  if (sealing) {
    // Pale daub fills the joints behind the logs.
    const daub = 0xcdb894;
    const top = (height: number) => Math.min(0.805 * fraction(sealing / 0.7), height + 0.03);
    mesh.box(daub, x, rearZ - 0.03, floor, w, 0.06, top(limit.rear));
    for (const xc of [x + 0.075, x + w - 0.075])
      mesh.box(daub, xc - 0.03, z + 0.075, floor, 0.06, d - 0.15, top(limit.side));
    const frontTop = top(limit.front);
    let start = x;
    for (const cut of [pane, door, { from: x + w, to: x + w, low: 0, high: 0 }]) {
      if (cut.from > start)
        mesh.box(daub, start, frontZ - 0.03, floor, cut.from - start, 0.06, frontTop);
      if (cut.high > cut.low) {
        if (cut.low > floor)
          mesh.box(
            daub,
            cut.from,
            frontZ - 0.03,
            floor,
            cut.to - cut.from,
            0.06,
            Math.min(frontTop, cut.low - floor),
          );
        if (floor + frontTop > cut.high)
          mesh.box(
            daub,
            cut.from,
            frontZ - 0.03,
            cut.high,
            cut.to - cut.from,
            0.06,
            floor + frontTop - cut.high,
          );
      }
      start = cut.to;
    }
    // A flat stone step before the door.
    if (sealing >= 0.7)
      rock3d(mesh, x + w * 0.5, z + d + 0.1, -0.03, 0.2, 0.08, 0.11, seed + 9, 0x918672);
  }
  const front = z + d;
  if (sealing > 0.7) {
    // A board-and-batten door with a Z brace and iron strap hinges.
    const boards = 5;
    const fitted = Math.ceil(boards * fraction((sealing - 0.7) / 0.2));
    for (let b = 0; b < fitted; b++)
      mesh.box(
        shade(0x775436, 0.86 + random() * 0.25),
        doorFrom + 0.01 + ((doorTo - doorFrom - 0.02) * b) / boards,
        front - 0.07,
        floor,
        (doorTo - doorFrom - 0.02) / boards - 0.006,
        0.04,
        inside ? limit.front : 0.74,
      );
    if (fitted === boards && !inside) {
      for (const y of [floor + 0.12, floor + 0.6]) {
        mesh.box(0x6a4a30, doorFrom + 0.02, front - 0.035, y, doorTo - doorFrom - 0.04, 0.02, 0.05);
        const iron = 0x302d28;
        mesh.box(iron, doorFrom, front - 0.015, y + 0.01, 0.21, 0.012, 0.03);
        mesh.box(iron, doorFrom + 0.03, front - 0.018, y - 0.01, 0.024, 0.026, 0.07);
        for (const dx of [0.075, 0.135, 0.19])
          mesh.box(0x867868, doorFrom + dx, front - 0.004, y + 0.019, 0.012, 0.007, 0.012);
      }
      const brace: Vertex[] = [
        [doorFrom + 0.03, floor + 0.17, front - 0.022],
        [doorFrom + 0.08, floor + 0.17, front - 0.022],
        [doorTo - 0.03, floor + 0.6, front - 0.022],
        [doorTo - 0.08, floor + 0.6, front - 0.022],
      ];
      mesh.face(0x6a4a30, brace);
      // Bent iron pull with two feet fixed to the face of the door.
      for (const y of [0.34, 0.44])
        mesh.box(0x38312a, doorTo - 0.105, front - 0.032, floor + y, 0.024, 0.052, 0.022);
      mesh.box(0x594c3d, doorTo - 0.105, front + 0.012, floor + 0.34, 0.024, 0.018, 0.122);
    }
    if (sealing >= 0.95 && !inside) {
      // A four-pane window in a plank frame, with a sill board.
      const { low, high } = pane;
      mesh.box(0x2f3a3e, windowFrom, front - 0.08, low, windowTo - windowFrom, 0.02, high - low);
      for (const [fx, fy, fw, fh] of [
        [windowFrom, low, windowTo - windowFrom, 0.035],
        [windowFrom, high - 0.035, windowTo - windowFrom, 0.035],
        [windowFrom, low, 0.035, high - low],
        [windowTo - 0.035, low, 0.035, high - low],
        [(windowFrom + windowTo) / 2 - 0.012, low, 0.024, high - low],
        [windowFrom, (low + high) / 2 - 0.012, windowTo - windowFrom, 0.024],
      ])
        mesh.box(0x6e5438, fx, front - 0.09, fy, fw, 0.05, fh);
      mesh.box(
        0x8d6947,
        windowFrom - 0.04,
        front - 0.1,
        low - 0.03,
        windowTo - windowFrom + 0.08,
        0.1,
        0.03,
      );
    }
  }
  const roof = stageFraction(cabin, 2);
  if (!roof) return mesh;
  const eaves = 0.98,
    rise = 0.59,
    roofX = x - 0.12,
    roofWidth = w + 0.24;
  const chimneyX = cabin.origin.x + 0.12 + footprint.width - 0.24 - 0.6,
    chimneyZ = cabin.origin.y + 0.13 + 0.2;
  // Raise four pairs of rafters from the back wall forward, then shingle both slopes.
  const trusses = 4;
  const frame = fraction(roof / 0.15) * trusses;
  for (let i = 0; i < Math.ceil(frame); i++) {
    const trussZ = rearZ + ((frontZ - rearZ) * i) / (trusses - 1);
    const ridge = x + w / 2;
    for (const edge of [x, x + w]) {
      const raised = fraction(frame - i);
      const tip = edge + (ridge - edge) * raised;
      const height = eaves + rise * raised;
      const rail: Vertex[] = [
        [tip, height - 0.09, trussZ - 0.034],
        [edge, eaves - 0.09, trussZ - 0.034],
        [edge, eaves, trussZ - 0.034],
        [tip, height, trussZ - 0.034],
      ];
      const back = rail.map(([a, b, c]): Vertex => [a, b, c + 0.068]);
      mesh.face(0x805d3c, rail);
      mesh.face(0x805d3c, back);
      for (let j = 0; j < 4; j++) {
        const next = (j + 1) % 4;
        mesh.face(0x966f49, [rail[j], rail[next], back[next], back[j]]);
      }
    }
  }
  if (frame >= 1) gable(mesh, x, z + 0.02, w, eaves - 0.04, rise - 0.06, seed + 5);
  if (!inside && frame === trusses)
    gable(mesh, x, z + d - 0.02, w, eaves - 0.04, rise - 0.06, seed + 6);
  // Keep a strip of shingles at the back of the cutaway so progress is visible from inside.
  const depth = d + 0.2;
  shingleRoof(
    mesh,
    roofX,
    z - 0.1,
    roofWidth,
    depth,
    eaves,
    rise,
    0x8d6447,
    seed,
    0.1,
    fraction((roof - 0.15) / 0.85),
    inside ? 0.28 : depth,
  );
  const hearth = stageFraction(cabin, 4);
  if (!hearth) return mesh;
  if (inside) {
    cabinInterior(mesh, x, z, chimneyX, chimneyZ, floor, cabin.hearth.lit, seed, hearth);
    return mesh;
  }
  // A dry-stone chimney stack rising through the east slope.
  for (let course = 0; course < hearth * 10; course++) {
    const base = 1.12 + course * 0.08;
    const height = 0.08 * fraction(hearth * 10 - course);
    // Recess the dark core behind staggered joints. Alternate the through stones.
    mesh.box(0x595449, chimneyX + 0.012, chimneyZ + 0.012, base, 0.356, 0.326, height);
    const split = 0.3 + (course % 2) * 0.34 + random() * 0.08;
    for (const [start, end] of [
      [0, split],
      [split, 1],
    ]) {
      for (const side of [0, 1]) {
        const lip = random() * 0.012;
        const tone = shade(0xa19b8a, 0.74 + random() * 0.39);
        const span = end - start;
        if (course % 2)
          mesh.box(
            tone,
            chimneyX + side * 0.19 + (side ? 0 : -lip),
            chimneyZ + start * 0.35,
            base,
            0.19 + lip,
            span * 0.35 - 0.005,
            height * 0.94,
          );
        else
          mesh.box(
            tone,
            chimneyX + start * 0.38,
            chimneyZ + side * 0.175 + (side ? 0 : -lip),
            base,
            span * 0.38 - 0.005,
            0.175 + lip,
            height * 0.94,
          );
      }
    }
  }
  if (!cabin.complete) return mesh;
  mesh.box(0xaaa792, chimneyX - 0.04, chimneyZ - 0.04, 1.92, 0.46, 0.43, 0.07);
  mesh.box(0x2a2a27, chimneyX + 0.05, chimneyZ + 0.05, 1.99, 0.28, 0.25, 0.004);
  return mesh;
}

function cabinInterior(
  mesh: Mesh,
  x: number,
  z: number,
  chimneyX: number,
  chimneyZ: number,
  floor: number,
  lit: boolean,
  seed: number,
  progress: number,
) {
  if (progress === 1) {
    for (const dx of [0.24, 0.94]) mesh.box(0x70533a, x + dx, z + 0.22, floor, 0.1, 0.25, 0.22);
    mesh.box(0xab845d, x + 0.18, z + 0.19, floor + 0.22, 0.94, 0.31, 0.065);
    // A single bed along the west wall, with a linen pillow and a wool blanket.
    const bedX = x + 0.19;
    const bedZ = z + 0.6;
    for (const dx of [0, 0.41]) {
      for (const dz of [0, 0.91]) mesh.box(0x735039, bedX + dx, bedZ + dz, floor, 0.07, 0.07, 0.15);
    }
    mesh.box(0x946a48, bedX, bedZ, floor + 0.15, 0.48, 0.98, 0.07);
    mesh.box(0xd1ba91, bedX + 0.015, bedZ + 0.015, floor + 0.22, 0.45, 0.95, 0.08);
    mesh.box(0xeee1bf, bedX + 0.06, bedZ + 0.05, floor + 0.3, 0.36, 0.18, 0.07);
    mesh.box(0x577580, bedX, bedZ + 0.31, floor + 0.28, 0.48, 0.66, 0.045);
    mesh.box(0x879da0, bedX, bedZ + 0.31, floor + 0.325, 0.48, 0.08, 0.012);
  }
  const random = rng(seed + 3);
  for (let course = 0; course < progress * 6; course++) {
    mesh.box(
      shade(0x909081, 0.82 + random() * 0.3),
      chimneyX + (course % 2) * 0.01,
      chimneyZ,
      floor + course * 0.1,
      0.37,
      0.35,
      0.098 * fraction(progress * 6 - course),
    );
  }
  mesh.box(0x77766a, chimneyX - 0.1, chimneyZ + 0.23, floor, 0.57, 0.38, 0.22);
  if (progress < 0.3) return;
  mesh.box(0x989486, chimneyX - 0.07, chimneyZ + 0.32, 0.34, 0.1, 0.18, 0.24);
  if (progress < 0.5) return;
  mesh.box(0x989486, chimneyX + 0.35, chimneyZ + 0.32, 0.34, 0.1, 0.18, 0.24);
  if (progress < 0.75) return;
  mesh.box(0xa39c89, chimneyX - 0.09, chimneyZ + 0.29, 0.58, 0.56, 0.22, 0.1);
  mesh.box(0x3d3930, chimneyX + 0.03, chimneyZ + 0.35, 0.34, 0.32, 0.04, 0.21);
  log3d(mesh, chimneyX + 0.04, chimneyZ + 0.45, 0.34, 0.28, 0.035, true, seed);
  if (lit) mesh.round(0xffaf49, chimneyX + 0.18, chimneyZ + 0.43, 0.37, 0.12, 0.01, 0.2, 5);
}

// --- The settler -------------------------------------------------------------------------------
export type Pose = "idle" | "walk" | "carry" | "drag" | "chop" | "lift";

/** Canvas pack with leather lashings, three long-handled tools and an iron cooking pot. */
function toolPack3d(m: Mesh) {
  m.box(0xa98150, -0.104, -0.07, 0, 0.208, 0.14, 0.19);
  m.box(0xcaa673, -0.113, -0.083, 0.15, 0.226, 0.16, 0.06);
  for (const x of [-0.076, 0.052]) m.box(0x503724, x, -0.086, 0.006, 0.024, 0.166, 0.208);
  const wood = 0xa46f40,
    iron = 0x626a70;
  // The axe and pick heads stand above the pack. The spade rides blade up.
  for (const [x, z, height] of [
    [-0.09, 0.045, 0.32],
    [0.065, 0.046, 0.35],
    [0, -0.04, 0.27],
  ])
    m.round(wood, x, z, 0.02, 0.009, 0.01, height, 6);
  m.box(iron, -0.145, 0.029, 0.29, 0.067, 0.032, 0.044);
  m.box(0xb8baba, -0.154, 0.027, 0.28, 0.018, 0.036, 0.061);
  m.face(iron, [
    [-0.007, 0.338, 0.046],
    [0.058, 0.374, 0.046],
    [0.1, 0.37, 0.046],
    [0.158, 0.34, 0.046],
    [0.081, 0.356, 0.046],
    [0.047, 0.355, 0.046],
  ]);
  m.face(0x8f989a, [
    [-0.031, 0.269, -0.04],
    [0.031, 0.269, -0.04],
    [0.032, 0.312, -0.04],
    [0, 0.337, -0.04],
    [-0.032, 0.312, -0.04],
  ]);
  // A bright rim, dark interior and bail keep the pot readable at map scale.
  m.round(0x475358, 0.13, -0.035, 0.045, 0.047, 0.065, 0.082, 10);
  m.round(0xc4c7bf, 0.13, -0.035, 0.127, 0.068, 0.068, 0.009, 10);
  m.round(0x313b3e, 0.13, -0.035, 0.136, 0.056, 0.056, 0.001, 10);
  for (const x of [0.068, 0.184]) m.box(iron, x, -0.04, 0.12, 0.01, 0.01, 0.069);
  m.box(iron, 0.068, -0.04, 0.181, 0.126, 0.01, 0.01);
}

/**
 * The settler as jointed parts: legs swing from the hips and arms from the shoulders, so
 * the figure can walk, carry a load, drag a log and swing an axe. Faces +z.
 */
const figureMaterial = new THREE.MeshLambertMaterial({
  vertexColors: true,
  side: THREE.DoubleSide,
});
export function settlerRig(detailedFigure: boolean) {
  const preview = detailedFigure ? previewSettler() : undefined;
  const part = (build: (mesh: Mesh) => void) => {
    const mesh = new Mesh();
    build(mesh);
    const object = new THREE.Mesh(geometryOf([mesh]), figureMaterial);
    object.castShadow = true;
    object.userData.settler = true;
    return object;
  };
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const hipY = preview?.hip ?? 0.16;
  const legs = [-0.042, 0.042].map((dx) => {
    const pivot = new THREE.Group();
    pivot.position.set(preview ? Math.sign(dx) * 0.033 : dx, hipY, 0);
    pivot.add(
      preview?.leg() ??
        part((m) => {
          m.box(0x4a4236, -0.032, -0.032, -hipY + 0.035, 0.064, 0.064, hipY - 0.035);
          m.box(0x2e261e, -0.036, -0.04, -hipY, 0.072, 0.1, 0.045);
        }),
    );
    body.add(pivot);
    return pivot;
  });
  const torso = new THREE.Group();
  torso.position.y = hipY;
  body.add(torso);
  const toolPack = preview?.pack() ?? part(toolPack3d);
  toolPack.name = "worn tool pack";
  toolPack.position.set(0, preview ? 0.043 : 0.025, preview ? -0.072 : -0.145);
  torso.add(toolPack);
  torso.add(
    preview?.torso() ??
      part((m) => {
        m.round(0xb35232, 0, 0, 0, 0.1, 0.115, 0.2, 8);
        m.round(0x3b3027, 0, 0, 0.0, 0.103, 0.104, 0.03, 8);
        m.box(0x5b4a38, -0.07, 0.085, 0.04, 0.02, 0.015, 0.16);
        m.box(0x5b4a38, 0.05, 0.085, 0.04, 0.02, 0.015, 0.16);
        m.box(0xc59c5e, -0.019, 0.095, 0.005, 0.038, 0.013, 0.022);
        m.round(0x536e68, 0, 0, 0.181, 0.116, 0.071, 0.034, 8);
        m.face(0x607e75, [
          [-0.058, 0.194, 0.096],
          [0.045, 0.194, 0.103],
          [0.016, 0.123, 0.116],
        ]);
        m.round(0xd6a36f, 0, 0, 0.2, 0.05, 0.045, 0.035, 7);
      }),
  );
  const head =
    preview?.head() ??
    part((m) => {
      m.round(0xe0ae7c, 0, 0, 0.235, 0.075, 0.07, 0.1, 8);
      m.round(0x6b4a2e, 0, 0.012, 0.225, 0.07, 0.066, 0.04, 8);
      for (const dx of [-0.025, 0.025]) m.box(0x2a2018, dx - 0.007, 0.066, 0.3, 0.014, 0.01, 0.012);
      m.round(0xd09a68, 0, 0.066, 0.269, 0.016, 0.01, 0.028, 6);
      m.round(0x684e34, 0, 0, 0.32, 0.15, 0.15, 0.018, 12);
      m.round(0x7d5e3c, 0, 0, 0.338, 0.085, 0.07, 0.07, 10);
      m.round(0x3f3025, 0, 0, 0.338, 0.086, 0.084, 0.015, 10);
    });
  torso.add(head);
  const arms = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * (preview ? 0.066 : 0.125), preview?.shoulder ?? 0.18, 0);
    pivot.add(
      preview?.arm(side) ??
        part((m) => {
          m.box(0xa84a2c, -0.025, -0.025, -0.15, 0.05, 0.05, 0.155);
          m.box(0xc38155, -0.029, -0.029, -0.148, 0.058, 0.058, 0.032);
          m.round(0xe0ae7c, 0, 0, -0.19, 0.026, 0.03, 0.04, 6);
        }),
    );
    torso.add(pivot);
    return pivot;
  });
  // The axe sits in the right hand and swings with the arm.
  const axe = part((m) => {
    m.box(0x9c7a4e, -0.01, -0.01, -0.33, 0.02, 0.02, 0.32);
    m.face(0x8a8f92, [
      [0, -0.34, -0.035],
      [0, -0.34, 0.05],
      [0, -0.26, 0.07],
      [0, -0.27, -0.01],
    ]);
  });
  axe.position.set(0, preview ? -0.194 : -0.16, 0.02);
  axe.rotation.x = -Math.PI / 2;
  arms[1].add(axe);
  // A log is a 5-6 m stem section, about three times the settler's height. Both hands hold its
  // near end behind the hips and the far end trails on the ground.
  const dragLength = 1.05,
    dragRadius = 0.035,
    handHeight = preview ? 0.298 : 0.19;
  const dragged = part((m) =>
    log3d(m, 0, -dragLength, -dragRadius, dragLength, dragRadius, false, 3),
  );
  dragged.position.set(0, handHeight, -0.09);
  dragged.rotation.x = -Math.asin((handHeight - dragRadius) / dragLength);
  // Both hands can hold two pieces. Keep the first centred for a single load.
  const stone = new THREE.Group(),
    firewood = new THREE.Group();
  for (let i = 0; i < 2; i++) {
    stone.add(part((m) => rock3d(m, 0, 0.11, 0.1, 0.075, 0.054, 0.06, 9 + i)));
    firewood.add(part((m) => billet(m, -0.12 + i * 0.007, 0.11, 0.1, 0.24, 0.06, i + 11, true)));
  }
  stone.children[1].position.y = 0.046;
  firewood.children[1].position.z = 0.061;
  const carried = {
    logs: dragged,
    stone,
    firewood,
    food: part((m) => foodBasket(m, 0, 0.14, 0.07)),
    fur: part((m) => pelt(m, 0, 0.11, 0.07)),
    wateringCan: part((m) => wateringCan(m, 0, 0.12, 0.08)),
    water: part((m) => waterPail(m, 0, 0.12, 0.08)),
  };
  for (const item of Object.values(carried)) {
    item.visible = false;
    if (preview && item !== dragged) item.position.y -= 0.044;
    // The dragged log hangs from the hands but rests on the ground, so the body, not the
    // leaning torso, holds it.
    (item === dragged ? body : torso).add(item);
  }
  let phase = 0;
  /** Set the joints for a pose. `t` runs through a timed pose; `stride` is the walk's swing. */
  function pose(name: Pose, t: number, stride: number, distance: number) {
    phase += distance * 22;
    const swing = Math.sin(phase) * stride;
    body.position.y = Math.abs(Math.cos(phase)) * 0.012 * stride;
    legs[0].rotation.x = swing * 0.7;
    legs[1].rotation.x = -swing * 0.7;
    arms[0].rotation.set(-swing * 0.6, 0, -0.08);
    arms[1].rotation.set(swing * 0.6, 0, 0.08);
    torso.rotation.x = 0;
    body.position.z = 0;
    axe.visible = false;
    if (name === "carry") {
      const reach = preview ? -0.72 : -1.15;
      const grip = preview ? 0.09 : 0.25;
      arms[0].rotation.set(reach, 0, grip);
      arms[1].rotation.set(reach, 0, -grip);
    } else if (name === "drag") {
      // Lean into the haul with both hands gripping the log's end behind the hips.
      torso.rotation.x = 0.2;
      const grip = preview ? 0.22 : -0.15;
      arms[0].rotation.set(0.55, 0, grip);
      arms[1].rotation.set(0.55, 0, -grip);
    } else if (name === "chop") {
      // Two swings: raise over the shoulder, then strike down and forward.
      axe.visible = true;
      const swingT = (t * 2) % 1;
      const raise = swingT < 0.55 ? swingT / 0.55 : 1 - (swingT - 0.55) / 0.45;
      const arm = -0.5 - raise * 2.3;
      arms[0].rotation.set(arm, 0, 0.3);
      arms[1].rotation.set(arm, 0, -0.3);
      torso.rotation.x = 0.35 - raise * 0.45;
    } else if (name === "lift") {
      const bend = Math.sin(Math.min(1, t) * Math.PI);
      torso.rotation.x = bend * 0.7;
      body.position.y = -bend * 0.04;
      legs[0].rotation.x = legs[1].rotation.x = -bend * 0.35;
      arms[0].rotation.set(-bend * 0.9, 0, -0.1);
      arms[1].rotation.set(-bend * 0.9, 0, 0.1);
    }
  }
  function carry(material: keyof typeof carried | undefined, count = 1) {
    stone.children[1].visible = firewood.children[1].visible = count > 1;
    firewood.position.z = count > 1 ? -0.03 : 0;
    for (const [name, item] of Object.entries(carried)) item.visible = name === material;
  }
  return { root, pose, carry };
}
