import * as THREE from "three";
import { canvasTexture, seeded } from "./scene3d-common";
import { lookParams, type SceneLook } from "./scene3d-look";
import {
  bedHeight,
  centre,
  columns,
  EAST,
  freedom,
  GRAVEL_SPAN,
  rows,
  type Section,
  SOUTH_EDGE,
  section,
  speedAt,
  WATER_LEVEL,
  WEST,
  WET_ROWS,
  wobble,
} from "./scene3d-river-shape";
import { waterMaterial } from "./scene3d-water";
import { LAND_ROWS } from "./world";

export interface RiverOptions {
  /** The moon is directional too. Water glints follow the actual sun. */
  light: { sun: THREE.DirectionalLight; hemisphere: THREE.HemisphereLight };
  /** Ask the scene for another frame. */
  invalidate: () => void;
  /** Software WebGL refreshes the moving surface less frequently. */
  software: boolean;
}

/** Water colours, from a clear summer river to a cold grey one. */
const colours = {
  clear: { shallow: new THREE.Color(0x76906a), deep: new THREE.Color(0x1b3f46) },
  grey: { shallow: new THREE.Color(0x6e746e), deep: new THREE.Color(0x283338) },
};
/** Reeds and bank grass by season: green, then straw. */
const reedColours: Record<SceneLook["season"], number> = {
  None: 0x7d9a4a,
  Spring: 0x86a64e,
  Summer: 0x82984a,
  Autumn: 0xa89150,
  Winter: 0xb0a27c,
  Thaw: 0x8e8458,
};

/**
 * The grass on either side of the river, cut to its wandering banks: a strip from the
 * clearing's edge down to the north bank where that bank wanders south, and the ground
 * beyond the south bank. Drawn with the ground's own material, so it meets the rest of it.
 */
export function riverGround(material: THREE.Material) {
  const positions: number[] = [];
  const quad = (x0: number, a0: number, b0: number, x1: number, a1: number, b1: number) => {
    positions.push(x0, 0, a0, x0, 0, b0, x1, 0, b1, x0, 0, a0, x1, 0, b1, x1, 0, a1);
  };
  const xs = columns();
  for (let i = 1; i < xs.length; i++) {
    const [x0, x1] = [xs[i - 1], xs[i]];
    const [s0, s1] = [section(x0), section(x1)];
    if (s0.north > LAND_ROWS + 1e-4 || s1.north > LAND_ROWS + 1e-4)
      quad(x0, LAND_ROWS, s0.north, x1, LAND_ROWS, s1.north);
    quad(x0, s0.south, SOUTH_EDGE, x1, s1.south, SOUTH_EDGE);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(
      Array.from({ length: positions.length / 3 }, () => [0, 1, 0]).flat(),
      3,
    ),
  );
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.name = "river banks";
  return mesh;
}

/** Look-driven values the stones' shader reads. */
const stoneLook = { stoneSnow: { value: 0 }, stoneWet: { value: 0 } };
/**
 * Stones darken where the water wets them and lie dark beneath it, darken in the rain, and
 * take snow on their upper faces above the waterline.
 */
function stoneMaterial(parameters: THREE.MeshLambertMaterialParameters, key: string) {
  const material = new THREE.MeshLambertMaterial(parameters);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, stoneLook);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vStoneY, vStoneUp;")
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
vec4 stoneWorld = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
stoneWorld = instanceMatrix * stoneWorld;
#endif
stoneWorld = modelMatrix * stoneWorld;
vStoneY = stoneWorld.y;
vStoneUp = inverseTransformDirection(transformedNormal, viewMatrix).y;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying float vStoneY, vStoneUp;\nuniform float stoneSnow, stoneWet;",
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
float above = vStoneY - (${WATER_LEVEL.toFixed(3)});
// A thin dark band where the water wets the stones, softened under snow.
float wetBand = 1.0 - smoothstep(-0.004, 0.018, above);
diffuseColor.rgb *= mix(vec3(1.0), vec3(0.52, 0.5, 0.46), wetBand * (1.0 - 0.75 * stoneSnow));
diffuseColor.rgb *= 1.0 - stoneWet * 0.3;
float lum = dot(diffuseColor.rgb, vec3(0.33));
float snowy = stoneSnow * smoothstep(0.35, 0.75, vStoneUp) * smoothstep(-0.002, 0.012, above);
snowy *= smoothstep(0.12, 0.3, lum + 0.15 * stoneSnow);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.96), snowy);`,
      );
  };
  material.customProgramCacheKey = () => `cabin-stone-${key}`;
  return material;
}

/** Shingle: rounded stones of mixed colour, each shaded on its south side. */
function shingleTexture(anisotropy: number) {
  const random = seeded(11);
  const size = 512;
  return canvasTexture(size, anisotropy, (ctx) => {
    ctx.fillStyle = "#7f7768";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 2600; i++) {
      const x = random() * size,
        y = random() * size;
      const big = random() < 0.08;
      const rx = (big ? 7 : 2) + random() * (big ? 8 : 5),
        ry = rx * (0.6 + random() * 0.35),
        tilt = random() * 3;
      const v = 95 + random() * 100,
        hue = random();
      // Grey granite, warm sandstone, a few dark and bluish stones.
      const [r, g, b] =
        hue < 0.5
          ? [v, v * 0.97, v * 0.92]
          : hue < 0.78
            ? [v * 1.05, v * 0.92, v * 0.74]
            : hue < 0.92
              ? [v * 0.62, v * 0.62, v * 0.62]
              : [v * 0.86, v * 0.9, v * 0.95];
      for (const dx of [-size, 0, size])
        for (const dy of [-size, 0, size]) {
          const px = x + dx,
            py = y + dy;
          if (px < -20 || py < -20 || px > size + 20 || py > size + 20) continue;
          ctx.fillStyle = "rgba(30,24,18,.45)";
          ctx.beginPath();
          ctx.ellipse(px + 0.9, py + 1.3, rx, ry, tilt, 0, 7);
          ctx.fill();
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          ctx.beginPath();
          ctx.ellipse(px, py, rx, ry, tilt, 0, 7);
          ctx.fill();
          ctx.fillStyle = "rgba(255,250,235,.22)";
          ctx.beginPath();
          ctx.ellipse(px - rx * 0.25, py - ry * 0.3, rx * 0.5, ry * 0.4, tilt, 0, 7);
          ctx.fill();
        }
    }
  });
}

/** A lumpy stone of radius about 1, flat-shaded: jittered so no two shapes match. */
function stoneGeometry(seed: number) {
  const geometry = new THREE.IcosahedronGeometry(1, 1);
  const position = geometry.getAttribute("position");
  const at = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    at.fromBufferAttribute(position, i);
    // Shared corners must move together, so the jitter depends only on the corner.
    const h = Math.sin(at.x * 12.9898 + at.y * 78.233 + at.z * 37.719 + seed * 4.1) * 43758.5;
    const k = 0.78 + (h - Math.floor(h)) * 0.4;
    at.multiplyScalar(k);
    // Flatter underneath, like a stone settled into the bed.
    if (at.y < 0) at.y *= 0.6;
    position.setXYZ(i, at.x, at.y, at.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** A clump of grass or reed blades about 1 high, darker at the base. */
function clumpGeometry() {
  const random = seeded(41);
  const positions: number[] = [],
    colors: number[] = [];
  for (let b = 0; b < 9; b++) {
    const a = random() * Math.PI * 2,
      r = random() * 0.12;
    const cx = Math.cos(a) * r,
      cz = Math.sin(a) * r;
    const h = 0.55 + random() * 0.45,
      lean = 0.05 + random() * 0.2,
      dir = random() * Math.PI * 2,
      w = 0.018;
    const px = -Math.sin(dir) * w,
      pz = Math.cos(dir) * w;
    positions.push(
      cx - px,
      0,
      cz - pz,
      cx + px,
      0,
      cz + pz,
      cx + Math.cos(dir) * lean,
      h,
      cz + Math.sin(dir) * lean,
    );
    colors.push(0.45, 0.45, 0.42, 0.5, 0.5, 0.46, 1.12, 1.1, 1.0);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

interface Stone {
  x: number;
  z: number;
  /** Centre height and half-sizes. */
  y: number;
  sx: number;
  sy: number;
  sz: number;
  turn: number;
  tone: number;
}

// The river south of the clearing: wandering banks of shingle, rocks and reeds sloping into
// a bed of pools and riffles, and the water running over it.
export function startRiver(
  scene: THREE.Scene,
  anisotropy: number,
  look: SceneLook,
  options: RiverOptions,
) {
  const random = seeded(11);
  const xs = columns();
  const sections = xs.map(section);

  // --- The bed: one sheet from bank to bank ----------------------------------------------
  // Dry shingle above the waterline, an earthy cut where the bank drops, and silt that
  // deepens towards the pools. The stones' shader adds the wet band and the snow.
  const positions: number[] = [],
    colors: number[] = [],
    uvs: number[] = [];
  const silt = new THREE.Color(0x6a6450),
    earth = new THREE.Color(0x79624a),
    shade = new THREE.Color();
  const grid = sections.map((s, i) =>
    rows(s).map((z, k, all) => {
      const x = xs[i];
      const y = bedHeight(x, z, s);
      const depth = WATER_LEVEL - y;
      const patch = wobble(x * 0.35, z * 0.9);
      shade.setScalar(0.92 + 0.12 * patch);
      // Sandier, warmer patches on the dry beaches.
      if (patch > 0.3) shade.multiply(new THREE.Color(1.04, 1.0, 0.9));
      if (depth > 0) shade.lerp(silt, Math.min(0.75, depth * 2)).multiplyScalar(1 - depth * 0.6);
      // The first and last rows share positions and gravel coordinates with
      // the land. Expose a narrow soil face just below that continuous edge.
      if (k === 0 || k === all.length - 1) shade.setScalar(1);
      else if (k === 1 || k === all.length - 2) shade.lerp(earth, 0.22);
      return { x, y, z, color: shade.clone() };
    }),
  );
  for (let i = 1; i < grid.length; i++)
    for (let k = 1; k < grid[i].length; k++) {
      for (const [a, b] of [
        [i - 1, k - 1],
        [i - 1, k],
        [i, k],
        [i - 1, k - 1],
        [i, k],
        [i, k - 1],
      ]) {
        const v = grid[a][b];
        positions.push(v.x, v.y, v.z);
        colors.push(v.color.r, v.color.g, v.color.b);
        uvs.push(v.x / GRAVEL_SPAN, v.z / GRAVEL_SPAN);
      }
    }
  const bedGeometry = new THREE.BufferGeometry();
  bedGeometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  bedGeometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  bedGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  bedGeometry.computeVertexNormals();
  const riverbed = new THREE.Mesh(
    bedGeometry,
    stoneMaterial(
      { map: shingleTexture(anisotropy), vertexColors: true, side: THREE.DoubleSide },
      "bed",
    ),
  );
  riverbed.receiveShadow = true;
  riverbed.name = "riverbed";
  scene.add(riverbed);

  // --- The water --------------------------------------------------------------------------
  // A flat sheet between the waterlines, each corner knowing the depth beneath it, how far
  // it lies from the deep line and how fast the water runs there. It comes in short reaches
  // so the camera culls those out of view.
  const { material, foam, uniforms } = waterMaterial();
  const REACH = 16;
  let start = 0;
  while (start < xs.length - 1) {
    let end = start;
    while (end < xs.length - 1 && xs[end] - xs[start] < REACH) end++;
    const wPositions: number[] = [],
      depths: number[] = [],
      flows: number[] = [];
    for (let i = start + 1; i <= end; i++)
      for (let k = WET_ROWS.first + 1; k <= WET_ROWS.last; k++)
        for (const [a, b] of [
          [i - 1, k - 1],
          [i - 1, k],
          [i, k],
          [i - 1, k - 1],
          [i, k],
          [i, k - 1],
        ]) {
          const v = grid[a][b],
            s = sections[a];
          wPositions.push(v.x, WATER_LEVEL, v.z);
          depths.push(Math.max(0, WATER_LEVEL - v.y));
          flows.push(v.z - centre(s), speedAt(v.z, s));
        }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(wPositions, 3));
    geometry.setAttribute("depth", new THREE.Float32BufferAttribute(depths, 1));
    geometry.setAttribute("flow", new THREE.Float32BufferAttribute(flows, 2));
    geometry.computeBoundingSphere();
    const water = new THREE.Mesh(geometry, material);
    water.name = "river water";
    // Only frames that actually draw some water ask for the next one.
    water.onBeforeRender = () => wake();
    scene.add(water);
    start = end;
  }

  // --- Rocks ------------------------------------------------------------------------------
  // Pebbles and cobbles on the shingle, stones in the shallows, a few boulders out in the
  // stream breaking the surface, and some half buried in the banks.
  const stones: Stone[] = [];
  const place = (x: number, z: number, size: number, sink: number) => {
    const sx = size * (0.9 + random() * 0.5),
      sy = size * (0.5 + random() * 0.35),
      sz = size * (0.75 + random() * 0.4);
    stones.push({
      x,
      z,
      y: bedHeight(x, z) - sy * sink,
      sx,
      sy,
      sz,
      turn: random() * Math.PI * 2,
      tone: random(),
    });
  };
  const near = () => -30 + random() * 80;
  const total = options.software ? 160 : 360;
  for (let i = 0; i < total; i++) {
    const x = random() < 0.75 ? near() : WEST + 10 + random() * (EAST - WEST - 20);
    const s = section(x);
    const kind = random();
    const north = random() < 0.5;
    if (kind < 0.45) {
      // On the shingle, just above or at the waterline.
      const f = 0.15 + random() * 0.95;
      const z = north
        ? s.north + (s.waterNorth - s.north) * f
        : s.south - (s.south - s.waterSouth) * f;
      place(x, z, 0.05 + random() ** 2 * 0.14, 0.35);
    } else if (kind < 0.8) {
      // In the shallows.
      const f = random() * 0.22;
      const z = north
        ? s.waterNorth + (s.waterSouth - s.waterNorth) * f
        : s.waterSouth - (s.waterSouth - s.waterNorth) * f;
      place(x, z, 0.08 + random() ** 2 * 0.26, 0.3);
    } else if (kind < 0.9) {
      // Boulders out in the stream.
      const z = s.waterNorth + (s.waterSouth - s.waterNorth) * (0.15 + random() * 0.7);
      place(x, z, 0.28 + random() * 0.3, 0.1);
    } else if (freedom(x) > 0.6 || !north) {
      // Half buried in the bank.
      const z = north ? s.north - 0.1 - random() * 0.6 : s.south + 0.1 + random() * 0.9;
      place(x, z, 0.12 + random() * 0.3, 0.45);
    }
  }
  // A few boulders where the camera looks first, so the clearing's own reach has white water.
  for (const [x, f, size] of [
    [2.6, 0.38, 0.42],
    [8.9, 0.62, 0.36],
    [13.2, 0.3, 0.3],
    [18.4, 0.5, 0.48],
    [5.4, 0.14, 0.26],
    [22.5, 0.72, 0.4],
    [-4.5, 0.55, 0.38],
  ]) {
    const s = section(x);
    place(x, s.waterNorth + (s.waterSouth - s.waterNorth) * f, size, 0.08);
  }
  // Water sorts small cobbles into patches around the low-water line.
  // A separate seed keeps existing boulders fixed across quality settings.
  const bars = seeded(271);
  for (let i = 0; i < 36; i++) {
    const x = -5 + bars() * 26;
    for (let j = 0; j < (options.software ? 8 : 18); j++) {
      const px = x + (bars() - 0.5) * 1.2,
        s = section(px);
      const z = (i % 2 ? s.waterNorth : s.waterSouth) + (bars() - 0.5) * 0.48;
      place(px, z, 0.022 + bars() ** 2 * 0.083, 0.28);
    }
  }
  const variants = [0, 1, 2].map(stoneGeometry);
  const rockMaterial = stoneMaterial({ color: 0xffffff, flatShading: true }, "rock");
  const matrix = new THREE.Matrix4(),
    turn = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0),
    at = new THREE.Vector3(),
    size = new THREE.Vector3(),
    tint = new THREE.Color();
  variants.forEach((geometry, v) => {
    const list = stones.filter((_, i) => i % 3 === v);
    const mesh = new THREE.InstancedMesh(geometry, rockMaterial, list.length);
    for (const [i, stone] of list.entries()) {
      turn.setFromAxisAngle(up, stone.turn);
      matrix.compose(
        at.set(stone.x, stone.y, stone.z),
        turn,
        size.set(stone.sx, stone.sy, stone.sz),
      );
      mesh.setMatrixAt(i, matrix);
      const t = stone.tone;
      const g = 0.3 + t * 0.24;
      tint.setRGB(g * (t > 0.6 ? 1.06 : 0.98), g, g * (t > 0.6 ? 0.88 : 0.97));
      mesh.setColorAt(i, tint);
    }
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = "river rocks";
    scene.add(mesh);
  });

  // White water around the stones that break the surface.
  const fPositions: number[] = [],
    locals: number[] = [];
  let breaking = 0;
  for (const stone of stones) {
    const below = WATER_LEVEL - stone.y;
    if (stone.y + stone.sy < WATER_LEVEL + 0.01 || below <= 0 || below >= stone.sy) continue;
    if (bedHeight(stone.x, stone.z) > WATER_LEVEL - 0.02) continue;
    // The stone's outline where it cuts the water.
    const r = Math.max(stone.sx, stone.sz) * 0.9 * Math.sqrt(1 - (below / stone.sy) ** 2);
    if (r < 0.05) continue;
    breaking++;
    const corner = (u: number, v: number) => {
      fPositions.push(stone.x + u * r, WATER_LEVEL + 0.004, stone.z + v * r);
      locals.push(u, v);
    };
    const [u0, u1, v0, v1] = [-1.6, 6.5, -2.8, 2.8];
    corner(u0, v0);
    corner(u0, v1);
    corner(u1, v1);
    corner(u0, v0);
    corner(u1, v1);
    corner(u1, v0);
  }
  const foamGeometry = new THREE.BufferGeometry();
  foamGeometry.setAttribute("position", new THREE.Float32BufferAttribute(fPositions, 3));
  foamGeometry.setAttribute("local", new THREE.Float32BufferAttribute(locals, 2));
  const white = new THREE.Mesh(foamGeometry, foam);
  white.name = "river foam";
  white.renderOrder = 1;
  scene.add(white);

  // --- Reeds and bank grass -----------------------------------------------------------------
  // Patches of reeds where the banks are free to wander, short grass along the edges, and
  // rushes standing in the shallows of the beaches. Along the clearing the north bank keeps
  // only low grass, so nothing tall stands in front of the tiles.
  type Clump = { x: number; z: number; scale: number };
  const clumps: Clump[] = [];
  const reedTotal = options.software ? 380 : 1100;
  for (let i = 0; i < reedTotal; i++) {
    const x = random() < 0.7 ? near() : WEST + 10 + random() * (EAST - WEST - 20);
    const s = section(x);
    const patchy = wobble(x * 0.37, 4.1) * 0.5 + wobble(x * 0.13, 1.7) * 0.5;
    const north = random() < 0.45;
    const where = random();
    if (where < 0.5) {
      // Along the grass edge: reeds in patches, short grass between them.
      const tall = patchy > 0.05 && (!north || freedom(x) > 0.5);
      const reach = tall ? 0.7 : 0.3;
      const off = (random() - 0.35) * reach;
      const z = north ? Math.max(LAND_ROWS + 0.03, s.north - off) : s.south + off;
      clumps.push({ x, z, scale: tall ? 0.4 + random() * 0.35 : 0.12 + random() * 0.1 });
    } else if (where < 0.8) {
      // Rushes at the water's edge on the wide beaches.
      const beach = north ? s.waterNorth - s.north : s.south - s.waterSouth;
      if (beach < 1 || patchy < -0.2) continue;
      const f = 0.75 + random() * 0.4;
      const z = north ? s.north + beach * f : s.south - beach * f;
      clumps.push({ x, z, scale: 0.3 + random() * 0.25 });
    } else {
      // Tufts poking up between the stones.
      const f = 0.1 + random() * 0.6;
      const z = north
        ? s.north + (s.waterNorth - s.north) * f
        : s.south - (s.south - s.waterSouth) * f;
      clumps.push({ x, z, scale: 0.08 + random() * 0.08 });
    }
  }
  const reedMaterial = new THREE.MeshLambertMaterial({
    color: reedColours.None,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  const reeds = new THREE.InstancedMesh(clumpGeometry(), reedMaterial, clumps.length);
  for (const [i, clump] of clumps.entries()) {
    turn.setFromAxisAngle(up, random() * Math.PI * 2);
    const s = clump.scale;
    matrix.compose(
      at.set(clump.x, bedHeight(clump.x, clump.z) - 0.005, clump.z),
      turn,
      size.set(s * (0.8 + random() * 0.4), s, s * (0.8 + random() * 0.4)),
    );
    reeds.setMatrixAt(i, matrix);
    const v = 0.8 + random() * 0.35;
    tint.setRGB(v * (0.95 + random() * 0.12), v, v * (0.9 + random() * 0.1));
    reeds.setColorAt(i, tint);
  }
  reeds.receiveShadow = true;
  reeds.name = "river reeds";
  scene.add(reeds);

  // --- Light: follow the scene's sun, sky and hemisphere ---------------------------------
  const { sun, hemisphere } = options.light;
  function followLight() {
    if (scene.background instanceof THREE.Color) uniforms.sky.value.copy(scene.background);
    uniforms.sunDir.value.subVectors(sun.position, sun.target.position).normalize();
    uniforms.sunColor.value.copy(sun.color).multiplyScalar(sun.intensity * 0.4);
    uniforms.light.value = Math.min(1.2, hemisphere.intensity * 0.55 + sun.intensity * 0.18);
  }

  // --- Motion ----------------------------------------------------------------------------
  // The scene renders on demand, so the water asks for its own frames, at most 30 a second,
  // while it is on screen and not frozen. Software WebGL uses a slower cadence.
  // The wait plus the wait for the next display refresh comes to about 1/30 s at 60 Hz.
  const FRAME_MS = options.software ? 220 : 20;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let time = 0,
    clock = 0,
    timer = 0,
    frozen = false,
    loop = !reduced.matches,
    grey = 0,
    frames = 0;
  function animate(_dt?: number) {
    frames++;
    const now = performance.now();
    const step = clock ? Math.min(0.1, (now - clock) / 1000) : 0;
    clock = now;
    if (!frozen && loop) time += step;
    uniforms.time.value = time;
    followLight();
    // The water paces itself through wake(); it never holds the scene's loop open.
    return false;
  }
  function wake() {
    if (loop && !frozen && !timer && document.visibilityState === "visible")
      timer = window.setTimeout(() => {
        timer = 0;
        options.invalidate();
      }, FRAME_MS);
  }
  reduced.addEventListener("change", () => {
    loop = !reduced.matches;
    options.invalidate();
  });
  document.addEventListener("visibilitychange", options.invalidate);

  /** Colder and greyer in autumn, rain and the cold spell; iced over in winter. */
  function setLook(next: SceneLook) {
    const winter = next.season === "Winter";
    grey =
      winter || next.weather !== "Clear" || next.season === "Thaw"
        ? 1
        : next.season === "Autumn"
          ? 0.45
          : 0;
    uniforms.shallow.value.copy(colours.clear.shallow).lerp(colours.grey.shallow, grey);
    uniforms.deep.value.copy(colours.clear.deep).lerp(colours.grey.deep, grey);
    const params = lookParams(next);
    uniforms.ice.value = params.ice;
    frozen = params.ice === 1;
    // The separate rock wakes have no depth mask. Keep them off the ice
    // shelves; the surface shader still shows riffles in the open channel.
    white.visible = params.ice === 0;
    uniforms.strength.value = frozen ? 0.08 : next.weather === "Rain" ? 0.55 : 0.35;
    stoneLook.stoneSnow.value = params.snow;
    stoneLook.stoneWet.value = params.wet;
    reedMaterial.color.setHex(reedColours[next.season]);
    if (params.wet > 0.3) reedMaterial.color.multiplyScalar(0.85);
  }
  setLook(look);

  /** Test hook: the water's clock and look, and switching its own frame loop on or off. */
  const hook = {
    state: () => ({
      time,
      frames,
      frozen,
      ice: uniforms.ice.value,
      grey,
      light: uniforms.light.value,
      running: loop && !frozen,
      textured: !!rockMaterial.map,
    }),
    /** The river's banks at x, and how much stands in and along it. */
    shape: (x: number) => {
      const s: Section = section(x);
      return {
        north: s.north,
        south: s.south,
        waterNorth: s.waterNorth,
        waterSouth: s.waterSouth,
        rocks: stones.length,
        breaking,
        reeds: clumps.length,
      };
    },
    run(on: boolean) {
      loop = on;
      options.invalidate();
    },
    look(next: SceneLook) {
      setLook(next);
      options.invalidate();
    },
  };
  return {
    setSurfaces(gravel: THREE.Texture, granite: THREE.Texture) {
      riverbed.material.map?.dispose();
      riverbed.material.map = gravel;
      riverbed.material.bumpMap = gravel;
      riverbed.material.bumpScale = 0.006;
      riverbed.material.needsUpdate = true;
      rockMaterial.map = granite;
      rockMaterial.bumpMap = granite;
      rockMaterial.bumpScale = 0.012;
      rockMaterial.color.setScalar(2.1);
      rockMaterial.needsUpdate = true;
    },
    setEnvironment(map: THREE.Texture | null) {
      uniforms.panorama.value = map;
      uniforms.reflectWoodland.value = !!map;
    },
    animate,
    setLook,
    hook,
  };
}
