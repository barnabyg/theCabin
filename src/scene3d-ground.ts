import * as THREE from "three";
import { footprintTiles } from "./cabin";
import { pileSpot } from "./cabin-layout";
import { laidLogs, stackedLogs } from "./log-layout";
import { land, plotIndex, plotTiles } from "./map-grid";
import { plans } from "./outbuilding";
import { canvasTexture, seeded } from "./scene3d-common";
import type { LookParams } from "./scene3d-look";
import { EAST, GRAVEL_SPAN, section, WEST } from "./scene3d-river-shape";
import { COLS, type Homestead, LAND_ROWS, type Point, walkRoute } from "./world";

// The ground at the scale of a tile of about 2 m: grass and packed earth textures blended
// by low-frequency noise so no repeat shows, worn earth where the settler walks and around
// buildings, soft contact shadows under objects, and grass tufts.

/** World units the ground map covers, and its resolution in pixels per unit. */
const area = { x: -42, z: -47, width: 100, depth: 56, scale: 16 };

// Sample the same meander as the bed. Two bytes per edge keep the blend
// aligned at close zoom without requiring float texture filtering.
function banks() {
  const width = 1024,
    data = new Uint8Array(width * 4);
  for (let i = 0; i < width; i++) {
    const s = section(WEST + ((EAST - WEST) * (i + 0.5)) / width);
    for (const [offset, z] of [
      [0, s.north],
      [2, s.south],
    ]) {
      const value = Math.round(z * 2048);
      data[i * 4 + offset] = value >> 8;
      data[i * 4 + offset + 1] = value & 255;
    }
  }
  const map = new THREE.DataTexture(data, width, 1);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

/** Periodic value noise in four independent channels, as raw data. */
function noiseTexture(size: number) {
  const data = new Uint8Array(size * size * 4);
  const random = seeded(29);
  for (let channel = 0; channel < 4; channel++) {
    const field = new Float32Array(size * size);
    let weight = 0;
    for (const [cells, amount] of [
      [4, 0.5],
      [8, 0.28],
      [16, 0.14],
      [32, 0.08],
    ]) {
      const lattice = Array.from({ length: cells * cells }, random);
      const at = (i: number, j: number) => lattice[(j % cells) * cells + (i % cells)];
      const smooth = (t: number) => t * t * (3 - 2 * t);
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const fx = (x / size) * cells,
            fy = (y / size) * cells;
          const i = Math.floor(fx),
            j = Math.floor(fy);
          const u = smooth(fx - i),
            v = smooth(fy - j);
          const top = at(i, j) * (1 - u) + at(i + 1, j) * u;
          const bottom = at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u;
          field[y * size + x] += (top * (1 - v) + bottom * v) * amount;
        }
      weight += amount;
    }
    for (let i = 0; i < size * size; i++) data[i * 4 + channel] = (field[i] / weight) * 255;
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Paint with wraparound so the texture tiles without a seam. */
function wrapped(
  size: number,
  x: number,
  y: number,
  reach: number,
  draw: (x: number, y: number) => void,
) {
  for (const dx of [-size, 0, size])
    for (const dy of [-size, 0, size]) {
      const px = x + dx,
        py = y + dy;
      if (px < -reach || py < -reach || px > size + reach || py > size + reach) continue;
      draw(px, py);
    }
}

function grassTexture(anisotropy: number) {
  const random = seeded(7);
  const size = 512;
  return canvasTexture(size, anisotropy, (ctx) => {
    ctx.fillStyle = "#5d7c3b";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 260; i++) {
      const r = 3 + random() * 10;
      ctx.fillStyle = `rgba(${70 + random() * 40},${58 + random() * 30},${36 + random() * 20},.35)`;
      wrapped(size, random() * size, random() * size, r, (x, y) => {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    ctx.lineCap = "round";
    for (let i = 0; i < 16000; i++) {
      const x = random() * size,
        y = random() * size,
        g = 95 + random() * 110,
        dry = random() < 0.12;
      const length = 4 + random() * 9,
        lean = (random() - 0.5) * 6;
      ctx.lineWidth = 0.8 + random() * 1.2;
      ctx.strokeStyle = dry
        ? `rgba(${g * 0.95},${g * 0.88},${g * 0.5},.85)`
        : `rgba(${g * 0.62},${g},${g * 0.42},.8)`;
      wrapped(size, x, y, 16, (px, py) => {
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(px + lean * 0.3, py - length * 0.6, px + lean, py - length);
        ctx.stroke();
      });
    }
  });
}

function earthTexture(anisotropy: number) {
  const random = seeded(13);
  const size = 512;
  return canvasTexture(size, anisotropy, (ctx) => {
    ctx.fillStyle = "#7a6248";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 400; i++) {
      const r = 4 + random() * 18,
        v = random();
      ctx.fillStyle = `rgba(${100 + v * 50},${80 + v * 40},${55 + v * 30},.3)`;
      wrapped(size, random() * size, random() * size, r, (x, y) => {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    for (let i = 0; i < 5000; i++) {
      const v = random() * 60;
      ctx.fillStyle = `rgba(${60 + v},${48 + v},${36 + v},.6)`;
      ctx.fillRect(random() * size, random() * size, 1.5, 1.5);
    }
    // Small stones pressed into the earth, each with a shadow on its south side.
    for (let i = 0; i < 260; i++) {
      const rx = 1.5 + random() * 4,
        ry = rx * (0.6 + random() * 0.3),
        tilt = random() * 3,
        v = 120 + random() * 80;
      wrapped(size, random() * size, random() * size, 8, (x, y) => {
        ctx.fillStyle = "rgba(40,30,20,.45)";
        ctx.beginPath();
        ctx.ellipse(x + 0.8, y + 1.2, rx, ry, tilt, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgb(${v},${v * 0.96},${v * 0.88})`;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, tilt, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  });
}

/** Small petals or leaves as an alpha mask; the season colours them. */
function speckTexture(anisotropy: number) {
  const random = seeded(17);
  const size = 256;
  const texture = canvasTexture(size, anisotropy, (ctx) => {
    ctx.clearRect(0, 0, size, size);
    for (let i = 0; i < 70; i++) {
      const r = 1.2 + random() * 2.2,
        tilt = random() * 3;
      ctx.fillStyle = `rgba(255,255,255,${0.7 + random() * 0.3})`;
      wrapped(size, random() * size, random() * size, 6, (x, y) => {
        ctx.beginPath();
        ctx.ellipse(x, y, r, r * 0.6, tilt, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  });
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}

function context(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas drawing is unavailable");
  return ctx;
}

/** A soft round shadow, dark in the middle and gone at the edge. */
let blob: THREE.Texture | undefined;
export function blobTexture() {
  if (blob) return blob;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = context(c);
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.5, "rgba(255,255,255,.6)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  blob = new THREE.CanvasTexture(c);
  return blob;
}

/** Look-driven values the ground shader reads; setLook changes them in place. */
export const groundLook = {
  grassTint: { value: new THREE.Color(1, 1, 1) },
  dryColor: { value: new THREE.Color(0xa8a160) },
  dryness: { value: 0.1 },
  speckColor: { value: new THREE.Color(0xe8e0b0) },
  speckAmount: { value: 0.15 },
  snow: { value: 0 },
  wet: { value: 0 },
  cold: { value: 0 },
};

/**
 * With `full` detail the ground blends two grass scales and finer noise, and scatters tufts
 * and clutter more densely. Software WebGL keeps a thinner scatter across the map.
 */
export function startGround(scene: THREE.Scene, anisotropy: number, full: boolean) {
  const noise = noiseTexture(256);
  const mapCanvas = document.createElement("canvas");
  mapCanvas.width = area.width * area.scale;
  mapCanvas.height = area.depth * area.scale;
  const map = context(mapCanvas);
  const groundMap = new THREE.CanvasTexture(mapCanvas);
  groundMap.flipY = false;
  groundMap.colorSpace = THREE.NoColorSpace;
  groundMap.wrapS = groundMap.wrapT = THREE.ClampToEdgeWrapping;
  // Shadows of the forest never change, so paint them once.
  const still = document.createElement("canvas");
  still.width = mapCanvas.width;
  still.height = mapCanvas.height;
  const stillCtx = context(still);
  stillCtx.fillStyle = "#000";
  stillCtx.fillRect(0, 0, still.width, still.height);

  const uniforms = {
    ...groundLook,
    banks: { value: banks() },
    softOcclusion: { value: false },
    grassMap: { value: grassTexture(anisotropy) },
    earthMap: { value: earthTexture(anisotropy) },
    speckMap: { value: speckTexture(anisotropy) },
    noiseMap: { value: noise },
    groundMap: { value: groundMap },
    groundRect: { value: new THREE.Vector4(area.x, area.z, area.width, area.depth) },
  };
  const material = new THREE.MeshLambertMaterial({ color: 0xffffff });
  let woodlandMaps:
    | { mossMap: { value: THREE.Texture }; gravelMap: { value: THREE.Texture } }
    | undefined;
  material.onBeforeCompile = (shader) => {
    if (woodlandMaps) Object.assign(shader.uniforms, woodlandMaps);
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vGround;")
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.0)).xz;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec2 vGround;
uniform sampler2D grassMap, earthMap, speckMap, noiseMap, groundMap;
#ifdef WOODLAND
uniform sampler2D mossMap, gravelMap,banks;
#endif
uniform vec4 groundRect;
uniform bool softOcclusion;
uniform vec3 grassTint, dryColor, speckColor;
uniform float dryness, speckAmount, snow, wet, cold;`,
      )
      .replace(
        "#include <map_fragment>",
        `vec2 p = vGround;
vec4 n1 = texture2D(noiseMap, p / 23.0);
vec3 grass = texture2D(grassMap, p / 1.7).rgb;
vec4 n2 = n1.gbar;
#ifdef FULL_DETAIL
n2 = texture2D(noiseMap, p / 5.3 + 0.37);
vec3 g2 = texture2D(grassMap, mat2(0.8, -0.6, 0.6, 0.8) * p / 2.45 + 0.5).rgb;
grass = mix(grass, g2, smoothstep(0.38, 0.62, n1.r));
#endif
grass *= mix(0.78, 1.2, n1.g) * mix(0.9, 1.1, n2.r) * grassTint;
grass = mix(grass, dryColor * mix(0.75, 1.15, n2.g), dryness * smoothstep(0.35, 0.75, n1.b));
vec2 siteUV=(p-groundRect.xy)/groundRect.zw;
vec4 site = texture2D(groundMap, siteUV);
float worn = smoothstep(0.2, 0.75, site.r * mix(0.7, 1.25, n2.a));
vec3 ground = grass;
if (worn > 0.0) ground = mix(grass, texture2D(earthMap, p / 1.5).rgb * mix(0.85, 1.12, n2.b), worn);
if (speckAmount > 0.0) {
  float speck = texture2D(speckMap, p / 1.3).a * speckAmount * (1.0 - worn) * smoothstep(0.3, 0.6, n1.a);
  ground = mix(ground, speckColor * mix(0.8, 1.15, n2.r), speck);
}
#ifdef WOODLAND
// World-space layers cross plot boundaries. The blue mask follows standing
// timber, while wear exposes soil even underneath a dense canopy.
vec2 q=p+0.085*(n2.rg-0.5);
vec3 moss=mix(texture2D(mossMap,q/0.92).rgb,
  texture2D(mossMap,mat2(0.8,-0.6,0.6,0.8)*q/1.26).rgb,smoothstep(0.34,0.66,n1.r));
vec3 gravel=texture2D(gravelMap,p/${GRAVEL_SPAN}).rgb;
float canopy=smoothstep(0.02,0.65,site.b+0.35*(n1.b-0.5));
float patches=smoothstep(0.37,0.69,n1.g+0.35*(n2.r-0.5));
float litter=(0.13+0.46*patches+0.36*canopy)*(1.0-worn);
ground=mix(ground,moss*grassTint,clamp(litter,0.0,0.94));
float grit=smoothstep(0.52,0.72,n2.b+0.17*n1.r);
ground=mix(ground,gravel,grit*(0.12+0.38*worn));
vec4 edges=texture2D(banks,vec2((p.x-(${WEST.toFixed(1)}))/${(EAST - WEST).toFixed(1)},0.5));
vec2 decodeEdge=vec2(256.0,1.0)*(255.0/2048.0);
float shore=min(abs(p.y-dot(edges.rg,decodeEdge)),abs(p.y-dot(edges.ba,decodeEdge)));
float bank=1.0-smoothstep(0.045,0.44+0.31*n2.a,shore);
ground=mix(ground,gravel,bank);
#endif
float cover = 0.0;
if (snow > 0.0) {
  // Shelter and exposure stay fixed in world space. Wear cuts through
  // the crust, then a narrow belt of damp soil follows the melting edge.
  vec2 crustNoise=texture2D(noiseMap,p*vec2(.51,.83)).rg;
  float drift = .45*n1.r + .30*n2.g + .15*n2.a + .10*crustNoise.r;
  float exposure = worn*.57 + site.b*.17 + .18*(crustNoise.g-.5);
  #ifdef WOODLAND
    exposure += bank*0.23;
  #endif
  float depth = snow - drift - exposure;
  cover = smoothstep(-0.055, 0.045, depth);
  float slush = smoothstep(-0.17, 0.01, depth);
  ground *= 1.0 - 0.29*slush;
  vec3 crust = mix(vec3(.31,.41,.52),vec3(.95,.97,.99),smoothstep(-.03,.64,depth));
  ground = mix(ground,crust*(.73+.27*crustNoise.r),cover);
}
ground *= 1.0 - wet * 0.32 * (1.0 - cover);
ground = mix(ground, ground * vec3(0.86, 0.94, 1.12), cold);
ground *= 1.0 - 0.62 * site.g;
diffuseColor.rgb *= ground;`,
      )
      .replace(
        "#include <aomap_fragment>",
        `
#include <aomap_fragment>
// Broaden the footprint only in indirect light. Direct sun and hearth light
// still reach the edge of a wall, even when it obscures part of the sky.
if(softOcclusion){
  vec2 d=vec2(0.14)/groundRect.zw;
  float nearby=texture2D(groundMap,siteUV+d).g+texture2D(groundMap,siteUV-d).g
    +texture2D(groundMap,siteUV+vec2(d.x,-d.y)).g+texture2D(groundMap,siteUV+vec2(-d.x,d.y)).g;
  reflectedLight.indirectDiffuse*=1.0-0.11*nearby;
}`,
      );
  };
  // Static instead of per-plot materials keep the ground one shader for every plane.
  if (full) material.defines = { FULL_DETAIL: "" };
  material.customProgramCacheKey = () => `cabin-ground-${full}-${!!woodlandMaps}`;

  // --- Grass tufts ---------------------------------------------------------------
  const random = seeded(31);
  const tuftGeometry = (() => {
    const positions: number[] = [],
      colors: number[] = [];
    for (let b = 0; b < 6; b++) {
      const a = (b * Math.PI * 2) / 6 + random();
      const h = 0.06 + random() * 0.06,
        lean = 0.02 + random() * 0.03,
        w = 0.008;
      const cx = Math.cos(a) * 0.012,
        cz = Math.sin(a) * 0.012;
      const px = -Math.sin(a) * w,
        pz = Math.cos(a) * w;
      positions.push(
        cx - px,
        0,
        cz - pz,
        cx + px,
        0,
        cz + pz,
        cx + Math.cos(a) * lean,
        h,
        cz + Math.sin(a) * lean,
      );
      colors.push(0.5, 0.5, 0.5, 0.55, 0.55, 0.55, 1.15, 1.15, 1.1);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    return geometry;
  })();
  const tuftMaterial = new THREE.MeshLambertMaterial({
    color: 0x6f9445,
    vertexColors: true,
    side: THREE.DoubleSide,
  });
  type Tuft = { x: number; z: number; scale: number; turn: number };
  const tuftSpots: Tuft[] = [];
  const scatter = (x0: number, z0: number, x1: number, z1: number, count: number, list: Tuft[]) => {
    for (let i = 0; i < count; i++)
      list.push({
        x: x0 + random() * (x1 - x0),
        z: z0 + random() * (z1 - z0),
        scale: 0.7 + random() * 0.7,
        turn: random() * Math.PI * 2,
      });
  };
  scatter(0, 0, COLS, LAND_ROWS - 0.15, COLS * LAND_ROWS * (full ? 9 : 3), tuftSpots);
  scatter(-7, -7, COLS + 7, 0, full ? 600 : 240, tuftSpots);
  scatter(-7, 0, 0, LAND_ROWS - 0.15, full ? 160 : 64, tuftSpots);
  scatter(COLS, 0, COLS + 7, LAND_ROWS - 0.15, full ? 160 : 64, tuftSpots);
  // Mix the clearing and perimeter before drawing a prefix at lower densities.
  const shuffle = seeded(417);
  for (let i = tuftSpots.length - 1; i > 0; i--) {
    const j = Math.floor(shuffle() * (i + 1));
    [tuftSpots[i], tuftSpots[j]] = [tuftSpots[j], tuftSpots[i]];
  }
  const tufts = new THREE.InstancedMesh(tuftGeometry, tuftMaterial, tuftSpots.length);
  tufts.receiveShadow = true;
  const tint = new THREE.Color();
  for (let i = 0; i < tuftSpots.length; i++) {
    tint.setScalar(0.8 + random() * 0.35);
    tint.g *= 0.95 + random() * 0.1;
    tufts.setColorAt(i, tint);
  }
  // Small field stones use the same exclusion mask as grass. They stay out
  // of the pickable group and are much smaller than collectible stone.
  const chips = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshLambertMaterial({ color: 0x968b77 }),
    Math.floor(tuftSpots.length / 4),
  );
  chips.receiveShadow = true;
  scene.add(tufts, chips);

  const matrix = new THREE.Matrix4(),
    rotation = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0),
    position = new THREE.Vector3(),
    scale = new THREE.Vector3();
  // --- The ground map: worn earth in red, contact shadow in green ------------------------------
  const px = (x: number) => (x - area.x) * area.scale,
    pz = (z: number) => (z - area.z) * area.scale;
  function shadow(
    ctx: CanvasRenderingContext2D,
    x: number,
    z: number,
    radius: number,
    strength: number,
    channel = "0,255,0",
  ) {
    const r = radius * area.scale;
    const g = ctx.createRadialGradient(px(x), pz(z), 0, px(x), pz(z), r);
    g.addColorStop(0, `rgba(${channel},${strength})`);
    g.addColorStop(0.55, `rgba(${channel},${strength * 0.55})`);
    g.addColorStop(1, `rgba(${channel},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(px(x) - r, pz(z) - r, r * 2, r * 2);
  }
  function softRect(x: number, z: number, w: number, d: number, blur: number, color: string) {
    map.filter = `blur(${blur * area.scale}px)`;
    map.fillStyle = color;
    map.fillRect(px(x), pz(z), w * area.scale, d * area.scale);
    map.filter = "none";
  }
  // Tight contact beneath each bottom log survives overcast skies, night and
  // software rendering. The higher layer never touches the soil.
  function logContact(x: number, z: number, count: number, alongX = false) {
    for (const log of laidLogs(x, z, count, alongX)) {
      if (log.height) continue;
      const r = log.radius;
      softRect(
        log.x - (alongX ? 0 : r),
        log.z - (alongX ? r : 0),
        alongX ? log.length : 2 * r,
        alongX ? 2 * r : log.length,
        0.05,
        "rgba(0,255,0,.9)",
      );
    }
  }
  stillCtx.globalCompositeOperation = "lighter";
  /** Contact shadows under the trees of the surrounding forest. */
  function setForest(trees: { x: number; z: number; w: number }[]) {
    for (const tree of trees) {
      shadow(stillCtx, tree.x, tree.z, 0.55 * tree.w, 0.5);
      shadow(stillCtx, tree.x, tree.z, 0.9 * tree.w, 0.8, "0,0,255");
    }
  }

  // Tiles the settler has walked, wearing a path as the days go by.
  const wear = new Map<number, number>();
  let from: Point | undefined;
  function walked(game: Homestead) {
    const to = game.position;
    if (from && from.x === to.x && from.y === to.y) return false;
    const steps = from ? walkRoute(from, to) : [to];
    for (const step of steps)
      wear.set(plotIndex(step), Math.min(1, (wear.get(plotIndex(step)) ?? 0) + 0.14));
    from = { ...to };
    return true;
  }

  let painted = "";
  let hidden = 0;
  const tileWear = new Float32Array(plotTiles.length);
  const blocked = new Uint8Array(plotTiles.length);
  /** Repaint wear and contact shadows, and thin the tufts, when the clearing changes. */
  function update(game: Homestead, stacked = false, oakAt?: (tile: Point) => boolean) {
    const moved = walked(game);
    const state = JSON.stringify([
      stacked,
      !!oakAt,
      game.plots.map((p) => [
        p.timber,
        p.rawStone,
        p.stock,
        p.site && [
          p.site.kind,
          "complete" in p.site && p.site.complete,
          "delivered" in p.site && p.site.delivered,
          "worked" in p.site && !!p.site.worked,
        ],
      ]),
      game.cabins.map((c) => [c.origin, c.facing, c.stage, c.unused("logs")]),
    ]);
    if (!moved && state === painted) return false;
    painted = state;
    const ctx = map;
    ctx.globalCompositeOperation = "source-over";
    ctx.filter = "none";
    ctx.drawImage(still, 0, 0);
    ctx.globalCompositeOperation = "lighter";
    tileWear.fill(0);
    blocked.fill(0);
    for (const [k, amount] of wear) {
      const x = plotTiles[k].x,
        y = plotTiles[k].y;
      tileWear[k] = amount;
      shadow(ctx, x + 0.5, y + 0.5, 0.62, Math.min(0.9, amount * 1.1), "255,0,0");
    }
    for (const cabin of game.cabins) {
      const { x, y } = cabin.origin;
      const { width, height } = cabin.size;
      for (const tile of footprintTiles(cabin.origin, cabin.size)) blocked[plotIndex(tile)] = 1;
      const [lx, , lz] = pileSpot(cabin, "logs");
      if (cabin.facing === "south") logContact(lx, lz, cabin.unused("logs"), true);
      else logContact(lx - 0.15, lz - 0.16, cabin.unused("logs"));
      if (!cabin.stage) {
        softRect(x, y, width, height, 0.15, "rgba(255,0,0,.35)");
        continue;
      }
      softRect(x - 0.25, y - 0.25, width + 0.5, height + 0.5, 0.25, "rgba(255,0,0,.9)");
      softRect(x + 0.05, y + 0.05, width - 0.1, height - 0.1, 0.12, "rgba(0,255,0,.55)");
      softRect(x + 0.11, y + 0.11, width - 0.22, height - 0.22, 0.055, "rgba(0,255,0,.45)");
      shadow(ctx, lx, lz, 0.9, 0.7, "255,0,0");
      for (const tile of footprintTiles(cabin.origin, cabin.size)) tileWear[plotIndex(tile)] = 1;
    }
    for (const [i, plot] of game.plots.entries()) {
      const x = plotTiles[i].x + 0.5,
        z = plotTiles[i].y + 0.5;
      const trunkZ = oakAt?.(plotTiles[i]) ? z : z + 0.22;
      const stumpZ = oakAt ? trunkZ : z;
      if (plot.timber === "Tree") {
        shadow(ctx, x, trunkZ, 0.5, 0.55);
        shadow(ctx, x, z, 1.45, 0.92, "0,0,255");
      }
      if (plot.timber === "Stump" || plot.timber === "Felled") shadow(ctx, x, stumpZ, 0.32, 0.5);
      if (plot.timber === "Felled") shadow(ctx, x + 0.55, stumpZ - 0.07, 0.3, 0.4);
      if (plot.rawStone) shadow(ctx, x, z, plot.rawStone > 2 ? 0.5 : 0.4, 0.6);
      if (plot.stock.logs && stacked) {
        for (const log of stackedLogs(x, z, plot.stock.logs))
          if (!log.height)
            softRect(log.x - 0.06, log.z - 0.16, 0.12, 0.32, 0.05, "rgba(0,255,0,.9)");
      } else if (plot.stock.logs) logContact(x, z, plot.stock.logs);
      if (plot.stock.stone) shadow(ctx, x, z - 0.2, 0.31, 0.27);
      if (plot.stock.firewood) shadow(ctx, x - 0.23, z + 0.25, 0.15, 0.18);
      const site = plot.site;
      if (site) {
        if (
          site.kind !== "Garden" &&
          !site.complete &&
          !site.worked &&
          plans[site.kind].material === "logs"
        )
          logContact(x - 0.04, z - 0.12, site.delivered);
        blocked[i] = 1;
        shadow(ctx, x, z, 0.62, site.kind === "Garden" ? 0.9 : 0.7, "255,0,0");
        if (site.kind !== "Garden" && (site.complete || site.worked))
          shadow(ctx, x, z - 0.08, 0.55, 0.6);
      }
      if (
        plot.timber ||
        plot.rawStone ||
        plot.stock.logs ||
        plot.stock.stone ||
        plot.stock.firewood
      )
        blocked[i] = Math.max(blocked[i], 2);
    }
    groundMap.needsUpdate = true;
    // Tufts give way to buildings, rocks and worn paths.
    hidden = 0;
    for (const [i, spot] of tuftSpots.entries()) {
      let s = spot.scale;
      const tile = { x: Math.floor(spot.x), y: Math.floor(spot.z) };
      if (land(tile)) {
        const k = plotIndex(tile);
        const cx = spot.x - Math.floor(spot.x) - 0.5,
          cz = spot.z - Math.floor(spot.z) - 0.5;
        if (blocked[k] === 1 || (blocked[k] === 2 && Math.hypot(cx, cz) < 0.32)) s = 0;
        s *= Math.max(0, 1 - tileWear[k] * 1.4);
      }
      if (!s) hidden++;
      rotation.setFromAxisAngle(up, spot.turn);
      matrix.compose(position.set(spot.x, 0, spot.z), rotation, scale.set(s, s, s));
      tufts.setMatrixAt(i, matrix);
      if (i < chips.instanceMatrix.count) {
        const r = s * 0.034;
        matrix.compose(
          position.set(spot.x + 0.035, 0.001, spot.z),
          rotation,
          scale.set(r, 0.46 * r, 0.72 * r),
        );
        chips.setMatrixAt(i, matrix);
      }
    }
    chips.instanceMatrix.needsUpdate = true;
    chips.computeBoundingSphere();
    tufts.instanceMatrix.needsUpdate = true;
    tufts.computeBoundingSphere();
    return true;
  }

  /** Dress the ground for the season and weather. */
  function setLook(params: LookParams) {
    groundLook.grassTint.value.setRGB(...params.grass);
    groundLook.dryColor.value.setHex(params.dry);
    groundLook.dryness.value = params.dryness;
    groundLook.speckColor.value.setHex(params.speck);
    groundLook.speckAmount.value = params.speckAmount;
    groundLook.snow.value = params.snow;
    groundLook.wet.value = params.wet;
    groundLook.cold.value = params.cold;
    tuftMaterial.color.setHex(params.tuft);
    chips.visible = params.snow < 0.5;
    tufts.visible = params.tuftHeight > 0;
    tufts.scale.y = Math.max(0.01, params.tuftHeight);
  }

  // Always resample the original paintings so repeated switches never blur them.
  const surfaces = [uniforms.grassMap, uniforms.earthMap].map((slot) => ({
    slot,
    original: slot.value,
  }));
  return {
    setQuality(size: number, density: number, softOcclusion: boolean) {
      uniforms.softOcclusion.value = softOcclusion;
      chips.count = Math.round(chips.instanceMatrix.count * density);
      tufts.count = Math.round(tuftSpots.length * density);
      for (const { slot, original } of surfaces) {
        if (slot.value.image.width === size) continue;
        slot.value.dispose();
        slot.value =
          size === original.image.width
            ? original
            : canvasTexture(size, anisotropy, (ctx) => {
                ctx.imageSmoothingQuality = "high";
                ctx.drawImage(original.image, 0, 0, size, size);
              });
        slot.value.needsUpdate = true;
      }
    },
    material,
    setWoodland(moss: THREE.Texture, gravel: THREE.Texture) {
      woodlandMaps = { mossMap: { value: moss }, gravelMap: { value: gravel } };
      material.defines = { ...material.defines, WOODLAND: "" };
      material.needsUpdate = true;
    },
    setForest,
    update,
    setLook,
    /** Contact mask at a world point, for scene checks independent of the GPU. */
    contactAt: (x: number, z: number) =>
      map.getImageData(Math.floor(px(x)), Math.floor(pz(z)), 1, 1).data[1],
    /** The look the ground shows now, for tests. */
    look: () => ({
      snow: groundLook.snow.value,
      wet: groundLook.wet.value,
      cold: groundLook.cold.value,
      grass: `#${groundLook.grassTint.value.getHexString()}`,
      specks: groundLook.speckAmount.value
        ? `#${groundLook.speckColor.value.getHexString()}`
        : null,
      tufts: tufts.visible,
    }),
    detail: () => ({
      woodlandGround: !!woodlandMaps,
      stones: chips.count,
      firstStone: Array.from(chips.instanceMatrix.array.slice(0, 16)),
      level: full ? "full" : "low",
      groundMap: `${mapCanvas.width}x${mapCanvas.height}`,
      tufts: tufts.count,
      surface: uniforms.grassMap.value.image.width,
      hiddenTufts: hidden,
      worn: [...wear.values()].filter((w) => w > 0).length,
    }),
  };
}
