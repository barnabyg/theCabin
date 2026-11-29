import * as THREE from "three";
import { Cabin } from "./cabin";
import { playLabourSound } from "./labour-sounds";
import type { Mesh } from "./map-mesh";
import { cabinModel, cabinPiles, plotModel } from "./map-models";
import type { Outbuilding } from "./outbuilding";
import { geometryOf } from "./scene3d-common";
import { COLS, type Homestead, type Labour } from "./world";

// Construction feedback in the 3D view, matching the canvas view's effects.ts: a cabin stage
// or outbuilding just built rises from its base, unless the system asks for reduced motion.
// Labour sounds play through the same labour sounds, so the sound toggle mutes them.
// Effects read the game but never change it.

const riseMs = 600;
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Where the world keeps the objects an effect briefly stands in for. */
export interface EffectTargets {
  plotObject(index: number): THREE.Object3D | undefined;
  cabinObject(cabin: Cabin): THREE.Object3D | undefined;
}

interface Animation {
  kind: "rise";
  start: number;
  object: THREE.Object3D;
  /** Draw the animation `t` of the way through, from 0 to 1. */
  step(t: number): void;
  /** The world object hidden while this plays. */
  hides?: () => THREE.Object3D | undefined;
  dispose(): void;
}
const durations = { rise: riseMs };

const modelLook = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
// The faces a model gains over `before`, keyed like Mesh.rise.
const faceKey = ({ color, vertices }: Mesh["raw"][number]) =>
  `${color}${vertices.map((v) => v.map((n) => n.toFixed(3)).join()).join()}`;
/** The model as it was plus the part just built, which grows up from its lowest point. */
function risingModel(after: Mesh[], before: Mesh[]) {
  const old = new Set(before.flatMap((mesh) => mesh.raw.map(faceKey)));
  const kept: Mesh["raw"] = [],
    fresh: Mesh["raw"] = [];
  for (const mesh of after)
    for (const face of mesh.raw) (old.has(faceKey(face)) ? kept : fresh).push(face);
  const base = fresh.length
    ? Math.min(...fresh.flatMap((face) => face.vertices.map(([, height]) => height)))
    : 0;
  const group = new THREE.Group();
  const geometries = [kept, fresh].map((faces) =>
    geometryOf([{ raw: faces } as Mesh], ([x, height, z]) => [x, height - base, z]),
  );
  const [still, growing] = geometries.map((geometry) => new THREE.Mesh(geometry, modelLook));
  still.position.y = growing.position.y = base;
  group.add(still, growing);
  return {
    group,
    grow(t: number) {
      growing.scale.y = Math.max(0.001, t);
    },
    dispose() {
      for (const geometry of geometries) geometry.dispose();
    },
  };
}

export function startEffects3d(
  scene: THREE.Scene,
  game: Homestead,
  targets: EffectTargets,
  terrain: HTMLElement,
  invalidate: () => void,
) {
  const animations: Animation[] = [];
  const group = new THREE.Group();
  scene.add(group);

  function start(animation: Animation) {
    animations.push(animation);
    group.add(animation.object);
  }

  function rise(target: Cabin | Outbuilding, now: number) {
    let model: ReturnType<typeof risingModel>;
    let hides: () => THREE.Object3D | undefined;
    if (target instanceof Cabin) {
      const inside = target.stage > 0 && target.contains(game.position);
      const before = new Cabin(target.origin, target.facing);
      before.stage = target.stage - 1;
      before.hearth = target.hearth;
      const piles = target.unused("logs") || target.unused("stone") ? [cabinPiles(target)] : [];
      model = risingModel(
        [cabinModel(target, inside, true), ...piles],
        before.stage ? [cabinModel(before, inside, true), ...piles] : piles,
      );
      hides = () => targets.cabinObject(target);
    } else {
      const index = game.plots.findIndex((plot) => plot.site === target);
      if (index < 0) return;
      const plot = game.plots[index];
      const x = (index % COLS) + 0.5,
        z = Math.floor(index / COLS) + 0.5;
      const floor = game.cabins.some(
        (c) => c.stage && c.contains({ x: index % COLS, y: Math.floor(index / COLS) }),
      )
        ? 0.13
        : 0;
      model = risingModel(
        [plotModel(plot, x, z, floor)],
        [plotModel(plot, x, z, floor, { ...target, complete: false, delivered: 0 })],
      );
      hides = () => targets.plotObject(index);
    }
    start({
      kind: "rise",
      start: now,
      object: model.group,
      step: (t) => model.grow(1 - (1 - t) ** 3),
      hides,
      dispose: model.dispose,
    });
  }

  // How far each cabin and outbuilding stood when last seen, to spot a stage just built.
  const built = new WeakMap<object, number>();
  function sites() {
    const found: [Cabin | Outbuilding, number][] = game.cabins.map((cabin) => [cabin, cabin.stage]);
    for (const { site } of game.plots)
      if (site && site.kind !== "Garden") found.push([site, Number(site.complete)]);
    return found;
  }
  function record() {
    for (const [target, stage] of sites()) built.set(target, stage);
  }

  game.onLabour = (labour: Labour) => {
    playLabourSound(labour.kind);
    const now = performance.now();
    if (!reducedMotion()) {
      for (const [target, stage] of sites()) {
        const before = built.get(target);
        if (before !== undefined && stage > before) rise(target, now);
      }
    }
    record();
    invalidate();
  };

  /** Advance every effect. Returns whether something needs the next frame. */
  function animate() {
    const now = performance.now();
    const shown = new Set<string>();
    for (let i = animations.length - 1; i >= 0; i--) {
      const animation = animations[i];
      const t = Math.min(1, (now - animation.start) / durations[animation.kind]);
      const hidden = animation.hides?.();
      if (t >= 1) {
        animations.splice(i, 1);
        group.remove(animation.object);
        animation.dispose();
        if (hidden) hidden.visible = true;
        continue;
      }
      if (hidden) hidden.visible = false;
      animation.step(t);
      shown.add(animation.kind);
    }
    // Lets tests and tools see which effects are in the scene, as in the canvas view.
    const effects = [...shown].sort().join(" ");
    if (terrain.dataset.effects !== effects) terrain.dataset.effects = effects;
    return animations.length > 0;
  }

  /** Bring the effects in line with the game after a render. */
  function sync() {
    // Sites reserved or loaded since the last labour start from where they stand.
    record();
    // Step at once too, so the scene's state is current even before the next frame.
    animate();
    invalidate();
  }

  return { animate, sync };
}
export type Effects3d = ReturnType<typeof startEffects3d>;
