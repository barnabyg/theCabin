import { type Cabin, footprint } from "./cabin";
import { currentDusk } from "./daylight";
import { playLabourSound } from "./labour-sounds";
import { project, type Vertex, view } from "./map-camera";
import { chimneyTop, placeOnCabin } from "./map-models";
import { COLS, type Homestead, type Labour, type Point } from "./world";
import type { Outbuilding } from "./outbuilding";

// Labour feedback: floating gains and costs, a falling tree, split chips, chimney smoke,
// a hearth glow at night and short sounds. Effects read the game but never change it.

const fallMs = 650;
const chipsMs = 700;
const riseMs = 600;
const floatMs = 1600;
const smokeFrameMs = 80;
const maxFloats = 6;

interface Fall {
  kind: "fall";
  index: number;
  start: number;
}
interface Chips {
  kind: "chips";
  tile: Point;
  start: number;
  pieces: { dx: number; dz: number; rise: number; spin: number }[];
}
// A cabin stage or outbuilding just built grows up from its base.
interface Rise {
  kind: "rise";
  target: object;
  start: number;
}
type Animation = Fall | Chips | Rise;
const durations = { fall: fallMs, chips: chipsMs, rise: riseMs };

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const minus = "−";

export function floatLines(labour: Labour) {
  if (labour.kind === "walk") return [];
  const lines = labour.gains.map(
    ([material, n]) => `+${n} ${material === "logs" && n === 1 ? "log" : material}`,
  );
  if (labour.minutes > 0) lines.push(`${minus}${labour.minutes} min`);
  return lines;
}

// Pixels per world unit at a point, for sizing round shapes in perspective.
function unitScale(at: Vertex) {
  const a = project(at),
    b = project([at[0] + 1, at[1], at[2]]);
  return b.x - a.x;
}

export function startEffects(
  game: Homestead,
  plane: HTMLElement,
  terrain: HTMLElement,
  repaint: () => void,
) {
  const animations: Animation[] = [];
  let frame: number | undefined;
  let lastPaint = 0;

  const litCabins = () => game.cabins.filter((cabin) => cabin.complete && cabin.hearth.lit);
  // The roof and upper chimney lift away while the settler is inside, so that flue has no smoke.
  const smoking = (cabin: Cabin) => !reducedMotion() && !cabin.contains(game.position);

  function float(labour: Labour) {
    const lines = floatLines(labour);
    if (!lines.length) return;
    const at = project([labour.tile.x + 0.5, 0.95, labour.tile.y + 0.5]);
    const box = document.createElement("div");
    box.className = reducedMotion() ? "labour-float" : "labour-float rising";
    // The status message already announces the result. Text lives in data attributes,
    // drawn by CSS, so it never joins the page's text or accessible names.
    box.setAttribute("aria-hidden", "true");
    box.style.left = `${(100 * at.x) / view.width}%`;
    box.style.top = `${(100 * at.y) / view.height}%`;
    for (const text of lines) {
      const line = document.createElement("span");
      line.dataset.text = text;
      box.append(line);
    }
    const floats = plane.querySelectorAll(".labour-float");
    if (floats.length >= maxFloats) floats[0].remove();
    plane.append(box);
    window.setTimeout(() => box.remove(), floatMs);
  }

  function animate(labour: Labour, now: number) {
    if (reducedMotion()) return;
    const { x, y } = labour.tile;
    if (labour.kind === "fell") animations.push({ kind: "fall", index: y * COLS + x, start: now });
    if (labour.kind === "split")
      animations.push({
        kind: "chips",
        tile: labour.tile,
        start: now,
        pieces: Array.from({ length: 12 }, (_, i) => {
          const angle = (i / 12) * Math.PI * 2 + Math.random() * 0.4;
          const reach = 0.35 + Math.random() * 0.35;
          return {
            dx: Math.cos(angle) * reach,
            dz: Math.sin(angle) * reach * 0.6,
            rise: 0.5 + Math.random() * 0.5,
            spin: (Math.random() - 0.5) * 12,
          };
        }),
      });
  }

  function prune(now: number) {
    for (let i = animations.length - 1; i >= 0; i--) {
      const animation = animations[i];
      if (now - animation.start > durations[animation.kind]) animations.splice(i, 1);
    }
  }

  function tick(now: number) {
    frame = undefined;
    prune(now);
    if (!animations.length && !litCabins().some(smoking)) {
      repaint();
      return;
    }
    // Smoke alone drifts slowly, so it repaints at a lower rate.
    if (animations.length || now - lastPaint >= smokeFrameMs) {
      lastPaint = now;
      repaint();
    }
    frame = requestAnimationFrame(tick);
  }

  function sync() {
    // Sites reserved or loaded since the last labour start from where they stand.
    record();
    if (frame !== undefined) return;
    if (animations.length || litCabins().some(smoking)) frame = requestAnimationFrame(tick);
  }

  // How far each cabin and outbuilding stood when last seen, to spot a stage just built.
  const built = new WeakMap<object, number>();
  function sites() {
    const found: [object, number][] = game.cabins.map((cabin) => [cabin, cabin.stage]);
    for (const { site } of game.plots)
      if (site && site.kind !== "Garden") found.push([site, Number(site.complete)]);
    return found;
  }
  function record() {
    for (const [target, stage] of sites()) built.set(target, stage);
  }
  function rise(now: number) {
    for (const [target, stage] of sites()) {
      const before = built.get(target);
      if (before !== undefined && stage > before && !reducedMotion())
        animations.push({ kind: "rise", target, start: now });
    }
    record();
  }

  game.onLabour = (labour) => {
    playLabourSound(labour.kind);
    float(labour);
    const now = performance.now();
    animate(labour, now);
    rise(now);
    sync();
  };

  /** How far a felled tree has tipped, from 0 upright to 1 on the ground. */
  function falling(index: number) {
    const fall = animations.find((a): a is Fall => a.kind === "fall" && a.index === index);
    if (!fall) return;
    const t = Math.min(1, (performance.now() - fall.start) / fallMs);
    return t * t;
  }

  /** How far the newest part of a cabin or outbuilding has grown, eased from 0 to 1. */
  function rising(target: Cabin | Outbuilding) {
    const growth = animations.find((a): a is Rise => a.kind === "rise" && a.target === target);
    if (!growth) return;
    const t = Math.min(1, (performance.now() - growth.start) / riseMs);
    return 1 - (1 - t) ** 3;
  }

  function drawChips(ctx: CanvasRenderingContext2D, chips: Chips, now: number) {
    const t = Math.min(1, (now - chips.start) / chipsMs);
    const seconds = (t * chipsMs) / 1000;
    ctx.fillStyle = "#f0d39c";
    ctx.strokeStyle = "#7a5530";
    ctx.lineWidth = 0.8;
    ctx.globalAlpha = 1 - t * t;
    for (const piece of chips.pieces) {
      const height = 0.15 + piece.rise * seconds * 3 - 9 * seconds * seconds;
      const at = project([
        chips.tile.x + 0.5 + piece.dx * t,
        Math.max(0, height),
        chips.tile.y + 0.55 + piece.dz * t,
      ]);
      ctx.save();
      ctx.translate(at.x, at.y);
      ctx.rotate(piece.spin * t);
      ctx.fillRect(-4, -1.5, 8, 3);
      ctx.strokeRect(-4, -1.5, 8, 3);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  function drawSmoke(ctx: CanvasRenderingContext2D, top: Vertex, now: number) {
    const puffs = 7;
    for (let i = 0; i < puffs; i++) {
      const phase = (now / 3200 + i / puffs) % 1;
      const at: Vertex = [
        top[0] + 0.45 * phase + 0.05 * Math.sin(phase * 9 + i),
        top[1] + 0.1 + 1.1 * phase,
        top[2],
      ];
      const p = project(at);
      const radius = (0.08 + 0.26 * phase) * unitScale(at);
      ctx.globalAlpha = 0.5 * (1 - phase) * Math.min(1, phase * 6);
      ctx.fillStyle = "#e8e6df";
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // The glow sits at the door side, so it follows a turned cabin.
  function drawGlow(ctx: CanvasRenderingContext2D, cabin: Cabin, strength: number) {
    const { origin } = cabin;
    const centre = placeOnCabin(cabin, [
      origin.x + footprint.width / 2,
      0.35,
      origin.y + footprint.height - 0.1,
    ]);
    const p = project(centre),
      radius = 1.5 * unitScale(centre);
    const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
    gradient.addColorStop(0, `rgba(255,176,82,${(0.6 * strength).toFixed(3)})`);
    gradient.addColorStop(0.45, `rgba(255,132,48,${(0.25 * strength).toFixed(3)})`);
    gradient.addColorStop(1, "rgba(255,120,40,0)");
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = gradient;
    ctx.fillRect(p.x - radius, p.y - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  /** Paint smoke, glow and chips over the map. Call with the camera transform set. */
  function draw(ctx: CanvasRenderingContext2D) {
    const now = performance.now();
    prune(now);
    const shown = new Set<string>(animations.map((a) => a.kind));
    const still = reducedMotion();
    const dusk = currentDusk();
    for (const cabin of litCabins()) {
      if (dusk > 0) {
        shown.add("glow");
        // A gentle flicker, held steady when motion is reduced.
        const flicker = still ? 1 : 0.9 + 0.1 * Math.sin(now / 90) * Math.sin(now / 237);
        drawGlow(ctx, cabin, dusk * flicker);
      }
      if (smoking(cabin)) {
        shown.add("smoke");
        drawSmoke(ctx, chimneyTop(cabin), now);
      }
    }
    for (const animation of animations)
      if (animation.kind === "chips") drawChips(ctx, animation, now);
    // Lets tests and tools see which effects are on the canvas.
    terrain.dataset.effects = [...shown].sort().join(" ");
  }

  return { draw, falling, rising, sync };
}
export type Effects = ReturnType<typeof startEffects>;
