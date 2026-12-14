import { windTime, disturb } from "./scene3d-wind";
import { plotTiles, plotIndex } from "./map-grid";
import * as THREE from "three";
import { Cabin, footprint } from "./cabin";
import { playFootsteps } from "./footsteps";
import { playLabourSound } from "./labour-sounds";
import { Mesh, type Vertex } from "./mesh";
import { chimneyTop, firebox, placeOnCabin } from "./cabin-layout";
import type { Outbuilding } from "./outbuilding";
import { canvasTexture, geometryOf } from "./scene3d-common";
import {
  cabinModel3d,
  cabinPiles3d,
  needleMaterial,
  pine3d,
  plotModel3d,
  type TreeDetail,
} from "./scene3d-models";
import type { startLabels } from "./scene3d-labels";
import { type Homestead, type Labour, type Point, quantity } from "./world";

// Labour feedback in the 3D view: a felled tree
// topples, splitting throws chips, a stage just built rises, a lit hearth smokes and, from
// dusk, glows as a point light. Sounds play through the same labour sounds, so the sound
// toggle mutes them; with reduced motion only the static glow remains. Effects read the
// game but never change it.

const fallMs = 650;
const chipsMs = 700;
const riseMs = 600;
const smokePuffs = 7;
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Where the world keeps the objects an effect briefly stands in for. */
export interface EffectTargets {
  labour(event: Labour): void;
  fallingOak(index: number): THREE.Group | undefined;
  plotObject(index: number): THREE.Object3D | undefined;
  cabinObject(cabin: Cabin): THREE.Object3D | undefined;
}

interface Animation {
  kind: "fall" | "chips" | "rise";
  start: number;
  object: THREE.Object3D;
  /** Draw the animation `t` of the way through, from 0 to 1. */
  step(t: number): void;
  /** The world object hidden while this plays. */
  hides?: () => THREE.Object3D | undefined;
  dispose(): void;
}
const durations = { fall: fallMs, chips: chipsMs, rise: riseMs };

function fading(base: THREE.MeshLambertMaterial) {
  const material = base.clone();
  material.transparent = true;
  return material;
}
const modelLook = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
const chipGeometry = new THREE.BoxGeometry(0.11, 0.035, 0.045);
const chipLook = new THREE.MeshLambertMaterial({ color: 0xf0d39c });

// A soft round puff, white so the material colour can shade it for the hour.
let puff: THREE.Texture | undefined;
function puffTexture() {
  puff ??= canvasTexture(64, 1, (ctx) => {
    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.55, "rgba(255,255,255,.7)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);
  });
  return puff;
}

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
  const geometries = [kept, fresh].map((faces) => {
    const part = new Mesh();
    part.raw.push(...faces);
    return geometryOf([part], ([x, height, z]) => [x, height - base, z]);
  });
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
  labels: ReturnType<typeof startLabels>,
  terrain: HTMLElement,
  invalidate: () => void,
  currentDusk: () => number,
  /** How often drifting smoke redraws, in milliseconds. */
  smokeFrameMs = 80,
  /** The felled pine matches the clearing's pines. */
  trees: TreeDetail = "full",
) {
  const animations: Animation[] = [];
  const group = new THREE.Group();
  scene.add(group);

  function start(animation: Animation) {
    animations.push(animation);
    group.add(animation.object);
  }

  function fall(index: number, now: number) {
    // The standing oak is already detached. Borrow it for the same short
    // fall as a pine without allocating a second crown or changing species.
    const tile = plotTiles[index];
    disturb(tile.x + 1.45, tile.y + 0.6, now + fallMs * 0.85);
    chips(tile, now, true);
    const oak = targets.fallingOak(index);
    if (oak) {
      start({
        kind: "fall",
        start: now,
        object: oak,
        step(t) {
          oak.rotation.z = -t * t * 1.45;
        },
        hides: () => targets.plotObject(index),
        dispose() {
          oak.rotation.z = 0;
        },
      });
      return;
    }
    const x = plotTiles[index].x + 0.5,
      z = plotTiles[index].y + 0.72;
    const geometry = geometryOf([pine3d(0, 0, index, trees)]);
    const material = fading(modelLook);
    // The needle cards fade with the trunk.
    const needles = fading(needleMaterial);
    const tree = new THREE.Mesh(geometry, geometry.groups.length ? [material, needles] : material);
    tree.castShadow = true;
    tree.position.set(x, 0, z);
    start({
      kind: "fall",
      start: now,
      object: tree,
      // The pine tips to the east, easing in as it goes.
      step(t) {
        const tipped = t * t;
        tree.rotation.z = -tipped * 1.45;
        material.opacity = needles.opacity = Math.min(1, (1 - tipped) * 6);
      },
      hides: () => targets.plotObject(index),
      dispose() {
        geometry.dispose();
        material.dispose();
        needles.dispose();
      },
    });
  }

  function chips(tile: Point, now: number, felling = false) {
    const material = fading(chipLook);
    const pile = new THREE.Group();
    const pieces = Array.from({ length: 12 }, (_, i) => {
      const angle = (i / 12) * Math.PI * 2 + Math.random() * 0.4;
      const reach = 0.35 + Math.random() * 0.35;
      const chip = new THREE.Mesh(chipGeometry, material);
      chip.rotation.y = angle;
      pile.add(chip);
      return {
        chip,
        dx: Math.cos(angle) * reach,
        dz: Math.sin(angle) * reach,
        rise: 0.5 + Math.random() * 0.5,
        spin: (Math.random() - 0.5) * 12,
      };
    });
    start({
      kind: felling ? "fall" : "chips",
      start: now,
      object: pile,
      step(t) {
        const seconds = (t * chipsMs) / 1000;
        material.opacity = 1 - t * t;
        for (const { chip, dx, dz, rise, spin } of pieces) {
          const height = 0.15 + rise * seconds * 3 - 9 * seconds * seconds;
          chip.position.set(tile.x + 0.5 + dx * t, Math.max(0.02, height), tile.y + 0.55 + dz * t);
          chip.rotation.x = spin * t;
        }
      },
      dispose: () => material.dispose(),
    });
  }

  function rise(target: Cabin | Outbuilding, now: number, minutes: number) {
    let model: ReturnType<typeof risingModel>;
    let hides: () => THREE.Object3D | undefined;
    if (target instanceof Cabin) {
      const inside = target.stage > 0 && target.contains(game.position);
      const before = new Cabin(target.origin, target.facing, target.rules);
      before.stage = target.stage - 1;
      before.worked = Math.max(0, before.stages[before.stage].minutes - minutes);
      before.hearth = target.hearth;
      const piles = target.unused("logs") || target.unused("stone") ? [cabinPiles3d(target)] : [];
      model = risingModel(
        [cabinModel3d(target, inside), ...piles],
        [cabinModel3d(before, inside), ...piles],
      );
      hides = () => targets.cabinObject(target);
    } else {
      const index = game.plots.findIndex((plot) => plot.site === target);
      if (index < 0) return;
      const plot = game.plots[index];
      const x = plotTiles[index].x + 0.5,
        z = plotTiles[index].y + 0.5;
      const floor = game.cabins.some((c) => c.stage && c.contains(plotTiles[index])) ? 0.13 : 0;
      model = risingModel(
        [plotModel3d(plot, x, z, floor, index + 1)],
        [
          plotModel3d(
            { ...plot, site: { ...target, complete: false, delivered: 0 } },
            x,
            z,
            floor,
            index + 1,
          ),
        ],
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
    targets.labour(labour);
    playLabourSound(labour);
    if (labour.kind === "walk") playFootsteps(labour, quantity(game.load) > 0);
    labels.float(labour);
    const now = performance.now();
    if (!reducedMotion()) {
      if (labour.kind === "fell") fall(plotIndex(labour.tile), now);
      if (labour.kind === "split" || labour.kind === "buck") chips(labour.tile, now);
      for (const [target, stage] of sites()) {
        const before = built.get(target);
        if (before !== undefined && stage > before) rise(target, now, labour.minutes);
      }
    }
    record();
    invalidate();
  };

  // --- Hearths: smoke from the chimney and a warm light at the door ---------------------
  interface Hearth {
    light: THREE.PointLight;
    door: Vertex;
    smoke: THREE.Sprite[];
  }
  /** One point light per lit hearth. Their intensity follows the dusk. */
  const hearthLights = new THREE.Group();
  scene.add(hearthLights);
  const hearths = new Map<Cabin, Hearth>();
  const litCabins = () => game.cabins.filter((cabin) => cabin.complete && cabin.hearth.lit);
  // The roof and upper chimney lift away while the settler is inside, so that flue has no smoke.
  const smoking = (cabin: Cabin) => !reducedMotion() && !cabin.contains(game.position);

  function hearthOf(cabin: Cabin) {
    let hearth = hearths.get(cabin);
    if (hearth) return hearth;
    const light = new THREE.PointLight(0xffa452, 0, 7, 1.6);
    // The glow sits at the door side, so it follows a turned cabin.
    const { origin } = cabin;
    const door: Vertex = placeOnCabin(cabin, [
      origin.x + footprint.width / 2,
      0.55,
      origin.y + footprint.height + 0.25,
    ]);
    light.position.set(...door);
    light.userData.cabin = cabin;
    hearthLights.add(light);
    const smoke = Array.from({ length: smokePuffs }, () => {
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: puffTexture(),
          color: 0xe8e6df,
          transparent: true,
          depthWrite: false,
        }),
      );
      group.add(sprite);
      return sprite;
    });
    hearth = { light, smoke, door };
    hearths.set(cabin, hearth);
    return hearth;
  }
  function dropHearth(cabin: Cabin, hearth: Hearth) {
    hearthLights.remove(hearth.light);
    hearth.light.dispose();
    for (const sprite of hearth.smoke) {
      group.remove(sprite);
      sprite.material.dispose();
    }
    hearths.delete(cabin);
  }

  // The campfire glows like a hearth, low beside the tent. It has no chimney, so no smoke.
  const campLight = new THREE.PointLight(0xffa452, 0, 5, 1.6);
  function drawCampfire(now: number, shown: Set<string>, still: boolean, dusk: number) {
    const { pitched, campfire } = game.tent;
    const burning = !!pitched && !!campfire?.lit;
    if (!burning) {
      hearthLights.remove(campLight);
      return;
    }
    campLight.position.set(pitched.x + 0.78, 0.3, pitched.y + 0.76);
    hearthLights.add(campLight);
    const flicker = still ? 1 : 0.85 + 0.15 * Math.sin(now / 70) * Math.sin(now / 191);
    campLight.intensity = dusk * flicker * 3;
    if (dusk > 0) shown.add("glow");
  }

  function drawHearths(now: number, shown: Set<string>) {
    const lit = litCabins();
    for (const [cabin, hearth] of hearths) if (!lit.includes(cabin)) dropHearth(cabin, hearth);
    const still = reducedMotion();
    const dusk = currentDusk();
    drawCampfire(now, shown, still, dusk);
    for (const cabin of lit) {
      const { light, smoke, door } = hearthOf(cabin);
      // A gentle flicker, held steady when motion is reduced.
      const flicker = still ? 1 : 0.9 + 0.1 * Math.sin(now / 90) * Math.sin(now / 237);
      const top = chimneyTop(cabin);
      const inside = cabin.contains(game.position);
      light.position.set(...(inside ? firebox(cabin) : door));
      light.intensity = (inside ? 0.65 + 3.35 * dusk : dusk * 4) * flicker;
      if (dusk > 0) shown.add("glow");
      const puffing = smoking(cabin);
      if (puffing) shown.add("smoke");
      for (const [i, sprite] of smoke.entries()) {
        sprite.visible = puffing;
        if (!puffing) continue;
        const phase = (now / 3200 + i / smokePuffs) % 1;
        sprite.position.set(
          top[0] + 0.45 * phase + 0.05 * Math.sin(phase * 9 + i),
          top[1] + 0.1 + 1.1 * phase,
          top[2],
        );
        sprite.scale.setScalar(2.4 * (0.08 + 0.26 * phase));
        sprite.material.opacity = 0.5 * (1 - phase) * Math.min(1, phase * 6);
        sprite.material.color.setHex(0xe8e6df).multiplyScalar(1 - 0.6 * dusk);
      }
    }
    return lit.some(smoking);
  }

  // Smoke and wind share a single low-frequency redraw.
  window.matchMedia("(prefers-reduced-motion: reduce)").addEventListener("change", invalidate);
  let wake: number | undefined;
  function scheduleAmbient(on: boolean) {
    if (!on || wake !== undefined) return;
    wake = window.setTimeout(() => {
      wake = undefined;
      invalidate();
    }, smokeFrameMs);
  }

  /** Advance every effect. Returns whether something needs the next frame. */
  function animate() {
    const now = performance.now();
    const still = reducedMotion();
    windTime(now, still);
    const shown = new Set<string>();
    for (let i = animations.length - 1; i >= 0; i--) {
      const animation = animations[i];
      const t = Math.min(1, (now - animation.start) / durations[animation.kind]);
      const hidden = animation.hides?.();
      if (still || t >= 1) {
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
    const smoke = drawHearths(now, shown);
    // Lets tests and tools see which effects are in the scene.
    const effects = [...shown].sort().join(" ");
    if (terrain.dataset.effects !== effects) terrain.dataset.effects = effects;
    const moving = animations.length > 0;
    scheduleAmbient((smoke || !still) && !moving);
    return moving;
  }

  /** Bring the effects in line with the game after a render. */
  function sync() {
    // Sites reserved or loaded since the last labour start from where they stand.
    record();
    // Step at once too, so the scene's state is current even before the next frame.
    animate();
    invalidate();
  }

  /** The hearth lights' current strengths, for tests. */
  const hearthGlow = () =>
    hearthLights.children.map((light) => (light as THREE.PointLight).intensity);

  return { animate, sync, hearthLights, hearthGlow };
}
