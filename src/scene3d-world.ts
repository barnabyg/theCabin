import * as THREE from "three";
import { type Cabin, footprint, footprintTiles, obstructionAt } from "./cabin";
import type { Light } from "./daylight";
import type { Vertex } from "./map-camera";
import type { Mesh } from "./map-mesh";
import { cabinModel, cabinPiles, pine, plotModel, settler } from "./map-models";
import {
  COLS,
  coordinate,
  type Homestead,
  LAND_ROWS,
  openSite,
  type Plot,
  type Point,
  walkRoute,
  wooded,
} from "./world";

// Terrain, lighting and every object from game state, built from the game's own Mesh models.

/** Flatten Mesh faces into one vertex-coloured triangle list, optionally moving each mesh. */
function geometryOf(meshes: Mesh[], transform?: (v: Vertex, mesh: number) => Vertex) {
  const positions: number[] = [],
    colors: number[] = [];
  const color = new THREE.Color();
  for (const [index, mesh] of meshes.entries())
    for (const face of mesh.raw) {
      const vs = transform ? face.vertices.map((v) => transform(v, index)) : face.vertices;
      color.setHex(face.color, THREE.SRGBColorSpace);
      for (let i = 1; i + 1 < vs.length; i++)
        for (const v of [vs[0], vs[i], vs[i + 1]]) {
          positions.push(v[0], v[1], v[2]);
          colors.push(color.r, color.g, color.b);
        }
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}
// Some faces are modelled for one side only, so draw both.
const modelMaterial = new THREE.MeshLambertMaterial({
  vertexColors: true,
  side: THREE.DoubleSide,
});
function solid(geometry: THREE.BufferGeometry) {
  const object = new THREE.Mesh(geometry, modelMaterial);
  object.castShadow = object.receiveShadow = true;
  return object;
}

// Seeded so the forest and textures are the same on every load.
function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}
function canvasTexture(
  size: number,
  anisotropy: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Canvas drawing is unavailable");
  paint(ctx);
  const texture = new THREE.CanvasTexture(c);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

// --- Ground marks ------------------------------------------------------------------------
const quad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0.5);
const frames = new Map<string, THREE.BufferGeometry>();
/** An outline band just inside a w × d rectangle whose north-west corner is the origin. */
function frameGeometry(w: number, d: number, band = 0.05) {
  const key = `${w},${d},${band}`;
  let geometry = frames.get(key);
  if (geometry) return geometry;
  const strips = [
    [0, 0, w, band],
    [0, d - band, w, band],
    [0, band, band, d - 2 * band],
    [w - band, band, band, d - 2 * band],
  ];
  const positions: number[] = [];
  for (const [x, z, sw, sd] of strips)
    positions.push(
      ...[x, 0, z, x, 0, z + sd, x + sw, 0, z + sd],
      ...[x, 0, z, x + sw, 0, z + sd, x + sw, 0, z],
    );
  geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  frames.set(key, geometry);
  return geometry;
}
const flat = (color: number, opacity: number) =>
  new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
/** A translucent fill with an outline, lying on the ground. */
function groundMark(
  x: number,
  z: number,
  w: number,
  d: number,
  fill: THREE.Material | undefined,
  edge: THREE.Material,
  band = 0.05,
  lift = 0.012,
) {
  const group = new THREE.Group();
  if (fill) {
    const area = new THREE.Mesh(quad, fill);
    area.scale.set(w, 1, d);
    group.add(area);
  }
  group.add(new THREE.Mesh(frameGeometry(w, d, band), edge));
  group.position.set(x, lift, z);
  group.renderOrder = 1;
  return group;
}
const marks = {
  siteFill: flat(0xf3e0a7, 0.2),
  siteEdge: flat(0x897951, 0.9),
  blueprintFill: flat(0x486360, 0.38),
  blueprintEdge: flat(0xf5e5b6, 0.95),
  toClear: flat(0xc48034, 0.45),
  storageFill: flat(0x5db4bb, 0.38),
  storageEdge: flat(0x94e1dc, 1),
  selected: flat(0xfff0b7, 0.95),
  hoverFill: flat(0xfff4c4, 0.2),
  hoverEdge: flat(0xfff8dc, 1),
  focus: flat(0xfff3bc, 1),
  route: flat(0xfff8dc, 0.95),
};

// --- Terrain -----------------------------------------------------------------------------
function plane(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y: number,
  material: THREE.Material,
) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
  mesh.receiveShadow = true;
  return mesh;
}
function buildTerrain(scene: THREE.Scene, anisotropy: number) {
  const random = seeded(7);
  const grass = canvasTexture(512, anisotropy, (ctx) => {
    ctx.fillStyle = "#6f8f45";
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = `rgba(${90 + random() * 60},${120 + random() * 50},${50 + random() * 30},.25)`;
      ctx.beginPath();
      ctx.arc(random() * 512, random() * 512, 20 + random() * 60, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.lineWidth = 1;
    for (let i = 0; i < 9000; i++) {
      const x = random() * 512,
        y = random() * 512,
        g = 100 + random() * 90;
      ctx.strokeStyle = `rgba(${g * 0.6},${g},${g * 0.4},.7)`;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (random() - 0.5) * 4, y - 3 - random() * 5);
      ctx.stroke();
    }
  });
  const pebbles = canvasTexture(256, anisotropy, (ctx) => {
    ctx.fillStyle = "#8a8170";
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 500; i++) {
      const v = 110 + random() * 90;
      ctx.fillStyle = `rgb(${v},${v * 0.95},${v * 0.85})`;
      ctx.beginPath();
      ctx.ellipse(
        random() * 256,
        random() * 256,
        2 + random() * 5,
        2 + random() * 4,
        random() * 3,
        0,
        7,
      );
      ctx.fill();
    }
  });
  const tiled = (texture: THREE.Texture, w: number, h: number, tilesPerRepeat: number) => {
    const t = texture.clone();
    t.repeat.set(w / tilesPerRepeat, h / tilesPerRepeat);
    return new THREE.MeshLambertMaterial({ map: t });
  };
  const bank = LAND_ROWS;
  scene.add(plane(-80, -90, 96, bank, 0, tiled(grass, 176, 90 + bank, 3)));
  // The pebble banks sit a hair below the grass, and the riverbed slopes down between them,
  // so no seam opens at low camera angles.
  scene.add(plane(-80, bank - 0.02, 96, bank + 0.7, -0.008, tiled(pebbles, 176, 0.72, 1.2)));
  scene.add(plane(-80, bank + 8.4, 96, bank + 9.12, -0.008, tiled(pebbles, 176, 0.72, 1.2)));
  const bed: [number, number][] = [
    [bank + 0.5, -0.012],
    [bank + 1.4, -0.5],
    [bank + 7.6, -0.5],
    [bank + 8.6, -0.012],
  ];
  const bedPositions: number[] = [];
  for (let i = 1; i < bed.length; i++) {
    const [z0, y0] = bed[i - 1],
      [z1, y1] = bed[i];
    bedPositions.push(-80, y0, z0, -80, y1, z1, 96, y1, z1, -80, y0, z0, 96, y1, z1, 96, y0, z0);
  }
  const bedGeometry = new THREE.BufferGeometry();
  bedGeometry.setAttribute("position", new THREE.Float32BufferAttribute(bedPositions, 3));
  bedGeometry.computeVertexNormals();
  const riverbed = new THREE.Mesh(
    bedGeometry,
    new THREE.MeshLambertMaterial({ color: 0x5b5443, side: THREE.DoubleSide }),
  );
  riverbed.receiveShadow = true;
  scene.add(riverbed);
  // A placeholder river until the water ticket gives it motion.
  const water = plane(
    -80,
    bank + 0.6,
    96,
    bank + 8.5,
    -0.1,
    new THREE.MeshPhongMaterial({
      color: 0x4d7f80,
      specular: 0x9fc4c4,
      shininess: 90,
      transparent: true,
      opacity: 0.86,
    }),
  );
  water.receiveShadow = false;
  scene.add(water);
  scene.add(plane(-80, bank + 9.1, 96, 60, 0, tiled(grass, 176, 60 - bank - 9.1, 3)));

  const hillMaterial = new THREE.MeshLambertMaterial({ color: 0x46613f, flatShading: true });
  const hillShape = new THREE.IcosahedronGeometry(1, 2);
  for (let i = 0; i < 14; i++) {
    const hill = new THREE.Mesh(hillShape, hillMaterial);
    const angle = -Math.PI * 0.95 + (i / 13) * Math.PI * 0.9;
    hill.position.set(8 + Math.cos(angle) * 75, -4, -10 + Math.sin(angle) * 70);
    hill.scale.set(18 + random() * 14, 10 + random() * 12, 14 + random() * 10);
    scene.add(hill);
  }

  const grid: number[] = [];
  for (let x = 0; x <= COLS; x++) grid.push(x, 0.01, 0, x, 0.01, LAND_ROWS);
  for (let z = 0; z <= LAND_ROWS; z++) grid.push(0, 0.01, z, COLS, 0.01, z);
  const gridGeometry = new THREE.BufferGeometry();
  gridGeometry.setAttribute("position", new THREE.Float32BufferAttribute(grid, 3));
  scene.add(
    new THREE.LineSegments(
      gridGeometry,
      new THREE.LineBasicMaterial({ color: 0x2c2c18, transparent: true, opacity: 0.35 }),
    ),
  );
  for (const site of [wooded, openSite])
    scene.add(
      groundMark(
        site.x,
        site.y,
        footprint.width,
        footprint.height,
        marks.siteFill,
        marks.siteEdge,
        0.035,
        0.008,
      ),
    );

  // The forest around the clearing, one mesh and one draw call.
  const forest: Mesh[] = [];
  const scales: { x: number; z: number; s: number }[] = [];
  while (forest.length < 520) {
    const x = -40 + random() * 96,
      z = -45 + random() * (bank + 44);
    if (x > -3 && x < COLS + 3 && z > -4) continue;
    scales.push({ x, z, s: 0.85 + (forest.length % 10) * 0.04 });
    forest.push(pine(x, z, forest.length));
  }
  scene.add(
    solid(
      geometryOf(forest, ([vx, h, vz], i) => {
        const { x, z, s } = scales[i];
        return [x + (vx - x) * s, h * s, z + (vz - z) * s];
      }),
    ),
  );
}

// --- Objects from game state -------------------------------------------------------------
interface Built {
  signature: string;
  object: THREE.Object3D;
  geometry?: THREE.BufferGeometry;
}
/** What a plot shows, in words. A change rebuilds its mesh; tests read it too. */
function plotSignature(plot: Plot) {
  const parts: string[] = [];
  if (plot.timber) parts.push(plot.timber.toLowerCase());
  if (plot.rawStone) parts.push(`rock ${plot.rawStone}`);
  for (const material of ["logs", "stone", "firewood"] as const)
    if (plot.stock[material]) parts.push(`${plot.stock[material]} ${material}`);
  const site = plot.site;
  if (site?.kind === "Garden")
    parts.push(
      site.crop ? `garden ${site.crop.days}d${site.crop.watered ? " watered" : ""}` : "garden",
    );
  else if (site)
    parts.push(
      `${site.kind.toLowerCase()} ${site.complete ? "built" : `blueprint ${site.delivered}`}${"stored" in site && site.stored ? ` stored ${site.stored}` : ""}`,
    );
  return parts.join(", ");
}
function cabinSignature(game: Homestead, cabin: Cabin, inside: boolean) {
  const { x, y } = cabin.origin;
  const parts = [`cabin ${cabin.facing} stage ${cabin.stage}`];
  if (cabin.complete && cabin.hearth.lit) parts.push("lit");
  if (inside) parts.push("cutaway");
  for (const material of ["logs", "stone"] as const)
    if (cabin.unused(material)) parts.push(`${material} piled ${cabin.unused(material)}`);
  if (!cabin.stage) {
    const blocked = footprintTiles(cabin.origin, cabin.size).filter(
      (tile) => obstructionAt(game, tile, cabin) || game.plot(tile).stock.logs,
    );
    if (blocked.length) parts.push(`clear ${blocked.map(coordinate).join(" ")}`);
  }
  return `${coordinate({ x, y })} ${parts.join(", ")}`;
}

export function startWorld3d(scene: THREE.Scene, game: Homestead, anisotropy: number) {
  buildTerrain(scene, anisotropy);
  // Objects the pointer can pick. Each carries the tile it selects, if it is not the ground.
  const pickables = new THREE.Group();
  scene.add(pickables);
  const plots = new Map<number, Built>();
  const cabins = new Map<number, Built>();

  function replace(store: Map<number, Built>, key: number, built?: Built) {
    const old = store.get(key);
    if (old) {
      pickables.remove(old.object);
      old.geometry?.dispose();
    }
    if (built) {
      store.set(key, built);
      pickables.add(built.object);
    } else store.delete(key);
  }

  function buildPlot(i: number, plot: Plot, raised: number, signature: string): Built {
    const x = (i % COLS) + 0.5,
      z = Math.floor(i / COLS) + 0.5;
    const meshes = [plotModel(plot, x, z, raised)];
    if (plot.timber === "Tree") meshes.push(pine(x, z + 0.22, i));
    const geometry = geometryOf(meshes);
    const group = new THREE.Group();
    const body = solid(geometry);
    group.add(body);
    // Trees select their own tile wherever the crown hangs.
    if (plot.timber === "Tree") body.userData.tile = { x: x - 0.5, y: z - 0.5 };
    const site = plot.site;
    if (site && site.kind !== "Garden" && !site.complete)
      group.add(
        groundMark(x - 0.4, z - 0.38, 0.8, 0.76, marks.blueprintFill, marks.blueprintEdge, 0.04),
      );
    return { signature, object: group, geometry };
  }

  function buildCabin(cabin: Cabin, inside: boolean, signature: string): Built {
    const group = new THREE.Group();
    const { x, y } = cabin.origin;
    const { width, height } = cabin.size;
    const meshes = cabin.stage ? [cabinModel(cabin, inside, true)] : [];
    if (cabin.unused("logs") || cabin.unused("stone")) meshes.push(cabinPiles(cabin));
    const geometry = meshes.length ? geometryOf(meshes) : undefined;
    if (geometry) group.add(solid(geometry));
    if (!cabin.stage) {
      group.add(groundMark(x, y, width, height, marks.blueprintFill, marks.blueprintEdge, 0.06));
      for (const tile of footprintTiles(cabin.origin, cabin.size))
        if (obstructionAt(game, tile, cabin) || game.plot(tile).stock.logs)
          group.add(
            groundMark(
              tile.x + 0.08,
              tile.y + 0.08,
              0.84,
              0.84,
              marks.toClear,
              marks.blueprintEdge,
              0.03,
              0.014,
            ),
          );
    }
    return { signature, object: group, geometry };
  }

  const figure = new THREE.Group();
  const settlerBody = solid(geometryOf([settler(0, 0, 0)]));
  settlerBody.userData.settler = true;
  figure.add(settlerBody);
  pickables.add(figure);
  const figureGoal = new THREE.Vector3();
  let placed = false;

  const storage = groundMark(0, 0, 1, 1, marks.storageFill, marks.storageEdge, 0.07, 0.011);
  const selected = groundMark(0, 0, 1, 1, undefined, marks.selected, 0.05, 0.016);
  const hover = groundMark(0, 0, 1, 1, marks.hoverFill, marks.hoverEdge, 0.06, 0.018);
  const focus = groundMark(0, 0, 1, 1, undefined, marks.focus, 0.09, 0.02);
  for (const mark of [storage, selected, hover, focus]) {
    mark.visible = false;
    scene.add(mark);
  }

  // The walk preview: short dashes along the route, written into a fixed buffer.
  const dashesPerStep = 3,
    maxSteps = COLS + LAND_ROWS;
  const routePositions = new Float32Array(maxSteps * dashesPerStep * 18);
  const routeGeometry = new THREE.BufferGeometry();
  routeGeometry.setAttribute("position", new THREE.BufferAttribute(routePositions, 3));
  const route = new THREE.Mesh(routeGeometry, marks.route);
  route.frustumCulled = false;
  route.renderOrder = 2;
  route.visible = false;
  scene.add(route);
  function drawRoute(tile: Point) {
    const steps = walkRoute(game.position, tile);
    let n = 0;
    const half = 0.045,
      y = 0.022;
    for (let i = 1; i < steps.length && i <= maxSteps; i++) {
      const a = steps[i - 1],
        b = steps[i];
      const dx = b.x - a.x,
        dz = b.y - a.y;
      for (let d = 0; d < dashesPerStep; d++) {
        const t0 = (d + 0.2) / dashesPerStep,
          t1 = (d + 0.65) / dashesPerStep;
        const x0 = a.x + 0.5 + dx * t0,
          z0 = a.y + 0.5 + dz * t0,
          x1 = a.x + 0.5 + dx * t1,
          z1 = a.y + 0.5 + dz * t1;
        // Widen across the direction of travel.
        const wx = -dz * half,
          wz = dx * half;
        for (const [px, pz] of [
          [x0 - wx, z0 - wz],
          [x1 - wx, z1 - wz],
          [x1 + wx, z1 + wz],
          [x0 - wx, z0 - wz],
          [x1 + wx, z1 + wz],
          [x0 + wx, z0 + wz],
        ]) {
          routePositions[n++] = px;
          routePositions[n++] = y;
          routePositions[n++] = pz;
        }
      }
    }
    routeGeometry.attributes.position.needsUpdate = true;
    routeGeometry.setDrawRange(0, n / 3);
    route.visible = n > 0;
  }

  /** Bring the scene in line with the game. Rebuilds only the plots and cabins that changed. */
  function sync() {
    const stagedCabinAt = (tile: Point) => game.cabins.find((c) => c.stage && c.contains(tile));
    for (const [i, plot] of game.plots.entries()) {
      const tile = { x: i % COLS, y: Math.floor(i / COLS) };
      const cabin = stagedCabinAt(tile);
      // Under a roof the canvas view hides the floor's contents unless the settler is inside.
      const hidden = cabin?.roofed && !cabin.contains(game.position);
      const words = hidden ? "" : plotSignature(plot);
      const signature = words && cabin ? `${words}, raised` : words;
      if (plots.get(i)?.signature === signature) continue;
      replace(plots, i, signature ? buildPlot(i, plot, cabin ? 0.13 : 0, signature) : undefined);
    }
    for (const [i, cabin] of game.cabins.entries()) {
      const inside = cabin.stage > 0 && cabin.contains(game.position);
      const signature = cabinSignature(game, cabin, inside);
      if (cabins.get(i)?.signature !== signature)
        replace(cabins, i, buildCabin(cabin, inside, signature));
    }
    for (const key of [...cabins.keys()]) if (key >= game.cabins.length) replace(cabins, key);

    const floor = stagedCabinAt(game.position) ? 0.13 : 0;
    figureGoal.set(game.position.x + 0.5, floor, game.position.y + 0.57);
    if (!placed) {
      figure.position.copy(figureGoal);
      placed = true;
    }
    storage.visible = !!game.storage;
    if (game.storage) storage.position.set(game.storage.x, storage.position.y, game.storage.y);
    selected.visible = !game.planning;
    selected.position.set(game.selected.x, selected.position.y, game.selected.y);
    // The route starts wherever the settler now stands.
    setHover(hovered);
  }

  /** Walk the figure toward the settler's tile. Returns whether it is still moving. */
  function animate(dt: number) {
    const gap = figure.position.distanceTo(figureGoal);
    if (gap < 0.005) {
      figure.position.copy(figureGoal);
      return false;
    }
    const dx = figureGoal.x - figure.position.x,
      dz = figureGoal.z - figure.position.z;
    if (Math.abs(dx) + Math.abs(dz) > 0.01) figure.rotation.y = Math.atan2(dx, dz);
    figure.position.lerp(figureGoal, Math.min(1, dt * 9));
    return true;
  }

  let hovered: Point | undefined;
  function setHover(tile?: Point) {
    hovered = tile;
    hover.visible = !!tile;
    route.visible = false;
    if (!tile) return;
    hover.position.set(tile.x, hover.position.y, tile.y);
    const { minutes } = game.walkJob(tile);
    if (minutes && minutes <= game.daylight) drawRoute(tile);
  }
  function setFocus(tile?: Point) {
    focus.visible = !!tile;
    if (tile) focus.position.set(tile.x, focus.position.y, tile.y);
  }

  /** Each plot and cabin the scene shows, as "A1 tree" or "K4 cabin south stage 2". */
  function objects() {
    const list: string[] = [];
    for (const [i, { signature }] of plots)
      list.push(`${coordinate({ x: i % COLS, y: Math.floor(i / COLS) })} ${signature}`);
    for (const { signature } of cabins.values()) list.push(signature);
    list.push(`${coordinate(game.position)} settler`);
    return list.sort();
  }

  return {
    pickables,
    sync,
    animate,
    setHover,
    setFocus,
    objects,
    routeVisible: () => route.visible,
  };
}

// --- Light -------------------------------------------------------------------------------
export function startLight(scene: THREE.Scene) {
  const sky = new THREE.Color(0xb9d3e3);
  scene.background = sky;
  const fog = new THREE.Fog(sky, 40, 110);
  scene.fog = fog;
  const hemisphere = new THREE.HemisphereLight(0xdfeaff, 0x4d5a35, 1.1);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -26,
    right: 26,
    top: 26,
    bottom: -26,
    near: 1,
    far: 120,
  });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.target.position.set(COLS / 2, 0, LAND_ROWS / 2);
  scene.add(hemisphere, sun, sun.target);
  const noon = new THREE.Color(0xb9d3e3),
    evening = new THREE.Color(0xe7b48a),
    night = new THREE.Color(0x1d2836);
  let last = "";
  /** Follow the clock: the sun crosses from east to west by the south, warming then dimming. */
  function set(light: Light) {
    const key = `${light.progress.toFixed(3)},${light.glow.toFixed(3)},${light.dusk.toFixed(3)}`;
    if (key === last) return false;
    last = key;
    // The working day starts after sunrise and ends before sunset.
    const azimuth = Math.PI * (0.12 + 0.76 * light.progress);
    const height = Math.sin(azimuth);
    const elevation = Math.max(0.12, height * 1.05);
    const centre = sun.target.position;
    sun.position.set(
      centre.x + Math.cos(azimuth) * 40 * Math.cos(elevation),
      Math.sin(elevation) * 40,
      centre.z + Math.sin(azimuth) * 18,
    );
    const dim = 1 - 0.85 * light.dusk;
    sun.color.setRGB(1, 0.95 - light.glow * 0.25, 0.86 - light.glow * 0.45);
    sun.intensity = (1.2 + 1.3 * height) * dim;
    hemisphere.intensity = (0.8 + 0.4 * height) * (1 - 0.6 * light.dusk);
    sky
      .copy(noon)
      .lerp(evening, light.glow * 0.7)
      .lerp(night, light.dusk);
    fog.color.copy(sky);
    return true;
  }
  return { set, sun, hemisphere };
}
