import * as THREE from "three";
import { seeded } from "./scene3d-common";

// The foliage atlas: two pictures side by side, painted once. On the left a pine bough, its
// twig running from the root at the bottom to the tip at the top with needles along every
// branchlet; on the right a cluster of leaves on short twigs. Both are pale, so the card's
// vertex colour and the material colour give the green, and transparent between needles
// and leaves, so the cards' outlines break up.

const CELL = 512;

type Ctx = CanvasRenderingContext2D;
const grey = (v: number, a = 1) => `rgba(${v | 0},${v | 0},${(v * 0.97) | 0},${a})`;

/** Needles along a twig from (x0, y0) to (x1, y1), thinning and shortening to the tip. */
function needledTwig(
  ctx: Ctx,
  random: () => number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  length: number,
  width: number,
) {
  const dx = x1 - x0,
    dy = y1 - y0;
  const span = Math.hypot(dx, dy);
  const ux = dx / span,
    uy = dy / span;
  ctx.strokeStyle = grey(95);
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  const count = Math.round(span / 2.6);
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const px = x0 + dx * t,
      py = y0 + dy * t;
    const reach = length * (1 - t * 0.45) * (0.75 + random() * 0.5);
    for (const sideOf of [-1, 1]) {
      // Needles sweep forward from the twig, about 50 degrees out.
      const a = sideOf * (0.75 + random() * 0.45);
      const nx = ux * Math.cos(a) - uy * Math.sin(a),
        ny = ux * Math.sin(a) + uy * Math.cos(a);
      // Darker underneath and at the root, brightest at the fresh tips.
      const v = 130 + t * 70 + random() * 55;
      ctx.strokeStyle = grey(Math.min(255, v));
      ctx.lineWidth = 1.6 + random() * 0.9;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + nx * reach, py + ny * reach);
      ctx.stroke();
    }
  }
}

function paintBough(ctx: Ctx, random: () => number) {
  ctx.lineCap = "round";
  const x = CELL / 2;
  const root = CELL - 6,
    tip = 10;
  // Side branchlets, alternating and shorter towards the tip, then the main twig over them.
  const branchlets = 13;
  for (let i = 0; i < branchlets; i++) {
    const t = (i + 0.6) / (branchlets + 0.4);
    const y = root - (root - tip) * t;
    const sideOf = i % 2 ? 1 : -1;
    const length = (CELL * 0.44 * (1 - t * 0.7) + 18) * (0.85 + random() * 0.3);
    const angle = 0.75 + random() * 0.25;
    const ex = x + sideOf * Math.sin(angle) * length,
      ey = y - Math.cos(angle) * length;
    needledTwig(ctx, random, x, y, ex, ey, 22 - t * 8, 2.4);
    // A second, smaller branchlet off the longer ones.
    if (t < 0.6) {
      const mx = x + (ex - x) * 0.45,
        my = y + (ey - y) * 0.45;
      const bx = mx + sideOf * length * 0.22,
        by = my - length * 0.42;
      needledTwig(ctx, random, mx, my, bx, by, 16, 1.6);
    }
  }
  needledTwig(ctx, random, x, root, x + (random() - 0.5) * 14, tip, 30, 4);
}

/** One leaf: a pointed oval with a midrib, its stalk at (x, y). */
function leaf(ctx: Ctx, random: () => number, x: number, y: number, angle: number, size: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const v = 190 + random() * 65;
  ctx.fillStyle = grey(v);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(size * 0.42, -size * 0.45, 0, -size);
  ctx.quadraticCurveTo(-size * 0.42, -size * 0.45, 0, 0);
  ctx.fill();
  // The half away from the light, and the midrib.
  ctx.fillStyle = grey(v * 0.86);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(size * 0.42, -size * 0.45, 0, -size);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = grey(v * 0.62, 0.8);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(0, -size * 0.9);
  ctx.stroke();
  ctx.restore();
}

function paintLeaves(ctx: Ctx, random: () => number) {
  ctx.lineCap = "round";
  const cx = CELL / 2,
    root = CELL - 8;
  // Twigs fan out from the root; leaves cluster along and around them.
  const twigs = 7;
  const ends: [number, number, number][] = [];
  for (let i = 0; i < twigs; i++) {
    const a = -1.05 + (i / (twigs - 1)) * 2.1 + (random() - 0.5) * 0.2;
    const length = CELL * (0.55 + random() * 0.32) * (1 - Math.abs(a) * 0.2);
    const ex = cx + Math.sin(a) * length,
      ey = root - Math.cos(a) * length;
    ctx.strokeStyle = grey(100);
    ctx.lineWidth = 3 - Math.abs(a);
    ctx.beginPath();
    ctx.moveTo(cx, root);
    ctx.quadraticCurveTo(cx + Math.sin(a) * length * 0.3, root - length * 0.5, ex, ey);
    ctx.stroke();
    ends.push([ex, ey, a]);
  }
  for (let k = 0; k < 150; k++) {
    const [ex, ey, a] = ends[Math.floor(random() * ends.length)];
    const t = 0.35 + random() * 0.65;
    const x = cx + (ex - cx) * t + (random() - 0.5) * 40,
      y = root + (ey - root) * t + (random() - 0.5) * 40;
    leaf(ctx, random, x, y, a + (random() - 0.5) * 2.2, 34 + random() * 26);
  }
}

let atlas: THREE.Texture | undefined;
/** The foliage atlas, painted on first use. */
export function foliageAtlas() {
  if (atlas) return atlas;
  const canvas = document.createElement("canvas");
  canvas.width = CELL * 2;
  canvas.height = CELL;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas drawing is unavailable");
  const random = seeded(41);
  paintBough(ctx, random);
  ctx.translate(CELL, 0);
  paintLeaves(ctx, random);
  atlas = new THREE.CanvasTexture(canvas);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = 4;
  return atlas;
}
