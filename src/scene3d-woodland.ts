import type { DistanceDetail } from "./scene3d-distance";
import * as THREE from "three";
import woodlandUrl from "./art/woodland.jpg";
import { blobTexture } from "./scene3d-ground";
import { canvasTexture, seeded } from "./scene3d-common";
import { oak, oakLeaves } from "./scene3d-oak";
import { bedHeight, section, wobble } from "./scene3d-river-shape";
import type { Point } from "./world";

const tau = 2 * Math.PI;
const up = new THREE.Vector3(0, 1, 0);

function surfaces(image: HTMLImageElement, anisotropy: number) {
  function crop(x: number, y: number) {
    const w = image.naturalWidth / 2,
      h = image.naturalHeight / 2;
    const map = canvasTexture(Math.floor(Math.min(w, h)), anisotropy, (ctx) => {
      ctx.drawImage(
        image,
        x * w + 5,
        y * h + 5,
        w - 10,
        h - 10,
        0,
        0,
        ctx.canvas.width,
        ctx.canvas.height,
      );
    });
    // Mirroring hides hard edges between repeated photographic patches.
    map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping;
    return map;
  }
  const bark = crop(0, 0),
    moss = crop(1, 0),
    gravel = crop(0, 1),
    granite = crop(1, 1);
  return {
    moss,
    gravel,
    bark: new THREE.MeshStandardMaterial({
      map: bark,
      bumpMap: bark,
      bumpScale: 0.024,
      roughness: 0.93,
    }),
    rock: new THREE.MeshStandardMaterial({
      map: granite,
      bumpMap: granite,
      bumpScale: 0.016,
      roughness: 0.87,
    }),
    leaves: oakLeaves(anisotropy),
  };
}

function rosetteMap() {
  return canvasTexture(128, 1, (ctx) => {
    const shade = ctx.createLinearGradient(0, 0, 128, 0);
    for (const [t, c] of [
      [0, "#a4a595"],
      [0.46, "#dddac1"],
      [0.5, "#fffbe4"],
      [0.55, "#a5b18b"],
      [1, "#d1ce9e"],
    ] as const)
      shade.addColorStop(t, c);
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = "rgba(238,228,142,.48)";
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 12; i++)
      for (const edge of [0, 128]) {
        const y = 122 - i * 10;
        ctx.beginPath();
        ctx.moveTo(64, y);
        ctx.quadraticCurveTo(60 + (edge - 64) * 0.7, y - 12, edge, y - 30);
        ctx.stroke();
      }
  });
}

// Curved blades taper from a shaded base into warm tips. A broad, low rosette
// uses the same structure with a different profile.
function tuft(broad: boolean, random: () => number) {
  const p: number[] = [],
    uv: number[] = [],
    colours: number[] = [],
    indices: number[] = [];
  for (let j = 0; j < (broad ? 9 : 15); j++) {
    const a = tau * random(),
      x = Math.cos(a),
      z = Math.sin(a);
    const h = 0.055 + 0.084 * random(),
      lean = (broad ? 0.113 : 0.065) * (0.32 + random());
    const tint = new THREE.Color(broad ? 0x8d995a : random() > 0.22 ? 0x849c42 : 0xb9a258);
    const segments = broad ? 10 : 3;
    for (let k = 0; k <= segments; k++) {
      const t = k / segments,
        width = broad ? 0.018 * Math.sin(Math.PI * t) : 0.0041 * (1 - t);
      const reach = 0.009 + lean * t * t,
        y = h * t * (1 - (broad ? 0.77 : 0.32) * t);
      const i = p.length / 3;
      for (const side of [-1, 1]) {
        uv.push((side + 1) / 2, t);
        p.push(reach * x + z * side * width, y, reach * z - x * side * width);
        colours.push(
          ...tint
            .clone()
            .multiplyScalar((0.35 + t) * (side === 1 ? 1 : 0.75))
            .toArray(),
        );
      }
      if (k < segments) indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function granite(seed: number, detail = 2) {
  const geometry = new THREE.IcosahedronGeometry(1, detail);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const r =
      1 + 0.13 * Math.sin(4 * x + seed) * Math.cos(3 * z) + 0.055 * Math.sin(11 * y + 4 * z + seed);
    p.setXYZ(i, x * r, Math.min(y * r, 0.73 + 0.18 * x) + 0.09 * z, z * r);
  }
  geometry.computeVertexNormals();
  return geometry;
}

type Spot = {
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  depth: number;
  angle: number;
  tint: number;
};
function scatter(
  group: THREE.Group,
  name: string,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  spots: Spot[],
) {
  const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
  const at = new THREE.Vector3(),
    rotation = new THREE.Quaternion(),
    scale = new THREE.Vector3(),
    matrix = new THREE.Matrix4();
  spots.forEach((s, i) => {
    mesh.setMatrixAt(
      i,
      matrix.compose(
        at.set(s.x, s.y, s.z),
        rotation.setFromAxisAngle(up, s.angle),
        scale.set(s.width, s.height, s.depth),
      ),
    );
    mesh.setColorAt(i, new THREE.Color(s.tint, s.tint, s.tint));
  });
  mesh.name = name;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

// Extend the litter into shingle over the existing sloped bed. Feather both ends
// and sink below the water, preserving the game's river outline and picking.
function shingle(map: THREE.Texture) {
  const geometry = new THREE.PlaneGeometry(1, 1, 180, 22);
  const p = geometry.attributes.position,
    uv = geometry.attributes.uv;
  const colours: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = 8.5 + 11 * p.getX(i),
      s = section(x);
    const t = 0.5 - p.getY(i),
      z = 6.93 + (s.waterNorth - 6.93 + 0.16) * t;
    const y = z <= 7 ? 0.006 : bedHeight(x, z, s) + 0.009;
    p.setXYZ(i, x, y, z);
    uv.setXY(i, x / 0.83, z / 0.83);
    const shade = 1 - 0.47 * t;
    colours.push(
      shade,
      shade,
      shade,
      Math.min(1, (5.5 - Math.abs(x - 8.5)) * 1.2, t * 9, (1 - t) * 10),
    );
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colours, 4));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshLambertMaterial({ map, vertexColors: true, transparent: true }),
  );
  mesh.name = "Shingle";
  mesh.renderOrder = -1; // Lay the translucent edge down before the water from either bearing.
  mesh.receiveShadow = true;
  return mesh;
}

function undergrowth(art: ReturnType<typeof surfaces>, distance: DistanceDetail) {
  const group = new THREE.Group(),
    random = seeded(21507);
  group.add(shingle(art.gravel));
  const grass: Spot[] = [],
    herbs: Spot[] = [],
    stones: Spot[][] = [[], [], []],
    shadows: Spot[] = [];
  const floor = (x: number, z: number) => (z < 7 ? 0 : bedHeight(x, z));
  const inYard = (x: number, z: number) => x > 6.86 && x < 10.14 && z > 2.9 && z < 6.63;
  for (let i = 0; i < 4200; i++) {
    const x = 3.4 + 10.2 * random(),
      z = 0.35 + 6.85 * random();
    if (inYard(x, z) || wobble(2 * x, 2 * z) + random() * 0.8 < 0.22) continue;
    const size = (0.47 + random() * 0.94) * (z > 6.82 ? 1.42 : 1);
    const herb = random() < 0.13;
    (herb ? herbs : grass).push({
      x,
      z,
      y: floor(x, z) - 0.003,
      width: size,
      height: size,
      depth: size,
      angle: random() * tau,
      tint: 0.65 + random() * 0.68,
    });
  }
  const green = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  scatter(group, "Grass", tuft(false, random), green, grass);
  const herbsMaterial = green.clone();
  herbsMaterial.map = rosetteMap();
  scatter(group, "Understory", tuft(true, random), herbsMaterial, herbs);
  function stone(x: number, z: number, r: number) {
    if (inYard(x, z)) return;
    const y = floor(x, z),
      depth = r * (0.58 + random() * 0.44),
      angle = random() * tau;
    const height = r * (0.48 + random() * 0.63);
    stones[Math.floor(random() * stones.length)].push({
      x,
      z,
      y: y - 0.19 * height,
      width: r,
      height,
      depth,
      angle,
      tint: (0.57 + random() * 0.65) * (z > 7.34 ? 0.68 : 1),
    });
    if (z < 6.94 && r > 0.05)
      shadows.push({
        x,
        z,
        y: 0.004,
        width: r * 3.4,
        height: 1,
        depth: depth * 3.4,
        angle,
        tint: 1,
      });
  }
  // Boulder outcrops with smaller fragments, then water-sorted stones at the bank.
  for (const [x, z, r] of [
    [5.08, 4.96, 0.28],
    [6.24, 6.78, 0.23],
    [11.21, 6.61, 0.32],
    [10.86, 3.83, 0.24],
    [5.91, 2.85, 0.22],
  ]) {
    stone(x, z, r);
    for (let j = 0; j < 32; j++) {
      const a = tau * random(),
        d = r * (0.6 + random() * 2.2);
      stone(x + Math.cos(a) * d, z + Math.sin(a) * d, (r * (0.15 + random() * 0.53)) / (1 + d));
    }
  }
  for (let i = 0; i < 570; i++) {
    const x = 3.5 + random() * 10,
      z = 6.83 + random() * (section(x).waterNorth - 6.78);
    stone(x, z, 0.012 + 0.09 * random() ** 4);
  }
  for (const [i, spots] of stones.entries())
    distance.split(
      group,
      scatter(group, "Granite", granite(i * 5), art.rock, spots),
      granite(i * 5, 0),
      art.rock,
    );
  scatter(
    group,
    "Stone contact",
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: 0,
      map: blobTexture(),
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    }),
    shadows,
  );
  return group;
}

export async function woodland(anisotropy: number) {
  const image = new Image();
  image.src = woodlandUrl;
  await image.decode();
  return surfaces(image, Math.min(8, anisotropy));
}
export function sampleWoodland(art: ReturnType<typeof surfaces>, distance: DistanceDetail) {
  const ground = undergrowth(art, distance);
  // Cache only the handful of sample trees. Reattach on plot rebuild and drop
  // from the visible scene when the player fells one.
  const trees = new Map<string, THREE.Group>();
  function tree(tile: Point) {
    if (tile.x < 5 || tile.x > 12 || tile.y < 1 || tile.y > 5) return;
    const key = `${tile.x}/${tile.y}`;
    let model = trees.get(key);
    if (!model) {
      model = oak(tile, art.bark, art.leaves, distance);
      trees.set(key, model);
    }
    return model;
  }
  return { ground, tree };
}
