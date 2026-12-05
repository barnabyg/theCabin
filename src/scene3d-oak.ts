import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { canvasTexture, seeded } from "./scene3d-common";
import type { DistanceDetail } from "./scene3d-distance";
import type { Point } from "./world";

const up = new THREE.Vector3(0, 1, 0);
const tau = 2 * Math.PI;

// A forked spray with lobed, veined leaves. Transparent gaps carry through to its shadow.
export function oakLeaves(anisotropy: number) {
  const random = seeded(42);
  const map = canvasTexture(512, anisotropy, (ctx) => {
    function leaf(x: number, y: number, angle: number) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      const s = 0.72 + random() * 0.55;
      ctx.scale(s, s);
      const tone = 65 + random() * 63;
      const gradient = ctx.createLinearGradient(-17, 0, 18, 0);
      gradient.addColorStop(0, `rgb(${tone * 0.84},${tone},42)`);
      gradient.addColorStop(0.48, `rgb(${tone + 22},${tone + 42},62)`);
      gradient.addColorStop(0.52, `rgb(${tone},${tone + 20},39)`);
      gradient.addColorStop(1, `rgb(${tone + 29},${tone + 43},58)`);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (const side of [1, -1]) {
        for (let j = 0; j < 4; j++) {
          const k = side === 1 ? j : 3 - j;
          const y = -9 - k * 13;
          const w = side * (13 + 6 * Math.sin(k) + random() * 4);
          ctx.bezierCurveTo(w, y + side * 4, w * 1.3, y - side * 9, side * 7, y - side * 6);
        }
        if (side === 1) ctx.bezierCurveTo(12, -79, -12, -79, -7, -54);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(232,213,123,.48)";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -63);
      for (let i = 0; i < 4; i++)
        for (const side of [-1, 1]) {
          ctx.moveTo(0, -7 - i * 13);
          ctx.lineTo(side * 14, -12 - i * 13);
        }
      ctx.stroke();
      ctx.restore();
    }
    function twig(x: number, y: number, angle: number, length: number, n: number) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.strokeStyle = "#695035";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -length);
      ctx.stroke();
      for (let i = 0; i < n; i++)
        leaf(0, -length * (0.15 + (0.8 * i) / n), (i % 2 ? 1 : -1) * (0.62 + random() * 0.94));
      leaf(0, -length, 0.12);
      ctx.restore();
    }
    twig(256, 504, 0, 389, 17);
    for (let i = 0; i < 6; i++)
      twig(256, 451 - i * 53, (i % 2 ? 1 : -1) * (0.65 + random() * 0.36), 155 + random() * 41, 9);
  });
  map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping;
  return new THREE.MeshLambertMaterial({
    map,
    side: THREE.DoubleSide,
    alphaTest: 0.35,
    alphaToCoverage: true,
  });
}

// Sweep irregular, tapering rings along a centreline. The bark grain follows each limb.
export function limb(
  points: THREE.Vector3[],
  radius: number,
  tip: number,
  sides: number,
  coarse = false,
) {
  const path = new THREE.CatmullRomCurve3(points);
  const steps = (coarse ? 1 : 2) * (points.length - 1);
  const tube = new THREE.TubeGeometry(path, steps, 1, sides, false);
  const p = tube.attributes.position,
    uv = tube.attributes.uv;
  for (let row = 0; row <= steps; row++) {
    const t = row / steps,
      centre = path.getPointAt(t);
    for (let j = 0; j <= sides; j++) {
      const i = row * (sides + 1) + j,
        a = (tau * j) / sides;
      const ridges = 1 + 0.063 * Math.sin(5 * a + t) + 0.045 * Math.cos(9 * a - t);
      const flare = radius > 0.08 ? 1 + 0.57 * (1 - t) ** 16 : 1;
      const r = THREE.MathUtils.lerp(radius, tip, t) * ridges * flare;
      const v = new THREE.Vector3()
        .fromBufferAttribute(p, i)
        .sub(centre)
        .multiplyScalar(r)
        .add(centre);
      p.setXYZ(i, v.x, v.y, v.z);
      uv.setXY(i, j / sides, (t * path.getLength()) / Math.max(0.36, radius * tau));
    }
  }
  tube.computeVertexNormals();
  return tube;
}

export function oakProfile(tile: Point) {
  // Western plots have negative x. The generator preserves the seed sign,
  // which would turn a leaf shuffle index negative and abort woodland loading.
  const random = seeded(Math.abs(301 + tile.x * 911 + tile.y * 57));
  return { height: 2.75 + random() * 1.05, radius: 0.093 + random() * 0.052, random };
}
export function oak(
  tile: Point,
  bark: THREE.Material,
  leaves: THREE.Material,
  distance: DistanceDetail,
  scale: number,
) {
  const { random, height, radius } = oakProfile(tile);
  const root = new THREE.Group();
  root.name = "Woodland oak";
  root.position.set(tile.x + 0.5, 0, tile.y + 0.5);
  root.scale.setScalar(scale);
  const wood: THREE.BufferGeometry[] = [],
    coarse: THREE.BufferGeometry[] = [];
  // Both sweeps follow the same joints. The leaf cards and crown outline never move.
  function branch(points: THREE.Vector3[], radius: number, tip: number, sides: number) {
    coarse.push(limb(points, radius, tip, Math.max(3, Math.ceil(sides / 2)), true));
    return limb(points, radius, tip, sides);
  }
  const sprays: { matrix: THREE.Matrix4; colour: THREE.Color }[] = [];
  const radial = (angle: number, r: number, y: number) =>
    new THREE.Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r);
  const spine = Array.from(
    { length: 13 },
    (_, i) =>
      new THREE.Vector3(
        0.063 * Math.sin(i * 0.62),
        (height * i) / 12 - 0.035,
        0.042 * Math.sin(i * 1.37),
      ),
  );
  wood.push(branch(spine, radius, 0.012, 19));
  for (let i = 0; i < 9; i++) {
    const a = (i * tau) / 9 + random() * 0.32;
    wood.push(
      branch(
        [
          radial(a, 0.03, 0.24),
          radial(a, 0.17, 0.055),
          radial(a + 0.23, 0.28, 0.018),
          radial(a, 0.38 + random() * 0.24, -0.046),
        ],
        radius * 0.63,
        0.012,
        8,
      ),
    );
  }
  function spray(base: THREE.Vector3, angle: number, reach: number) {
    const dir = radial(angle, reach, (random() - 0.22) * reach * 1.65);
    const rotation = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize());
    rotation.multiply(new THREE.Quaternion().setFromAxisAngle(up, random() * tau));
    const matrix = new THREE.Matrix4().compose(
      base,
      rotation,
      new THREE.Vector3(reach, dir.length(), 1),
    );
    const light = 0.68 + (base.y / height) * 0.6 + random() * 0.43;
    sprays.push({
      matrix,
      colour: new THREE.Color(light * (0.55 + random() * 0.37), light * 0.84, light * 1.22),
    });
  }
  // Lower limbs spread horizontally, upper ones reach towards the sky. Fork each limb
  // into secondary boughs and short twigs so the crown has open windows between clusters.
  for (let i = 0; i < 17; i++) {
    const t = i / 17,
      a = i * 2.399 + random() * 0.47;
    const start = spine[3 + Math.floor(t * 9)];
    const span = (0.67 + random() * 0.43) * (1 - 0.76 * t * t);
    const joints = [start];
    for (let j = 1; j <= 4; j++) {
      const f = j / 4;
      joints.push(
        start
          .clone()
          .add(
            radial(
              a + 0.12 * Math.sin(j * 2 + i),
              span * f,
              span * (0.25 * f + 0.34 * f * f) + random() * 0.07,
            ),
          ),
      );
    }
    wood.push(branch(joints, radius * (0.48 - 0.23 * t), 0.007, 9));
    for (let j = 1; j <= 4; j++) {
      const side = a + (j % 2 ? 1 : -1) * (0.46 + random() * 0.97);
      const mid = joints[j].clone().add(radial(side, 0.15, 0.08 + random() * 0.15));
      const end = mid
        .clone()
        .add(radial(side + 0.14, 0.13 + random() * 0.16, 0.08 + random() * 0.13));
      wood.push(branch([joints[j], mid, end], 0.021, 0.003, 6));
      for (let k = 0; k < 5; k++)
        spray(k < 2 ? mid : end, side + (k - 2) * 1.37, 0.28 + random() * 0.26);
    }
  }
  const near = mergeGeometries(wood),
    far = mergeGeometries(coarse);
  const trunk = new THREE.Mesh(near, bark);
  distance.track(root.position.clone().setY((scale * height) / 2), (distant) => {
    trunk.geometry = distant ? far : near;
  });
  const crown = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0),
    leaves,
    sprays.length,
  );
  crown.name = "Oak leaves";
  // A spray is mostly transparent. Picking its rectangular plane would hide
  // neighbouring plots behind gaps in the crown. Keep the woody branches,
  // trunk and roots selectable, even when the oak loses its leaves.
  crown.raycast = () => {};
  // A seeded shedding order leaves some sprays on every side of the oak.
  // Truncating in branch order would strip the tree from the ground up.
  for (let i = sprays.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [sprays[i], sprays[j]] = [sprays[j], sprays[i]];
  }
  sprays.forEach(({ matrix, colour }, i) => {
    crown.setMatrixAt(i, matrix);
    crown.setColorAt(i, colour);
  });
  // Keep full bounds even if the first view is a nearly bare November tree.
  crown.computeBoundingSphere();
  for (const mesh of [trunk, crown]) {
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.tile = tile;
    root.add(mesh);
  }
  return root;
}
