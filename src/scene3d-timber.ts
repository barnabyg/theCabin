import { wind } from "./scene3d-wind";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Point, Timber } from "./world";
import { plotIndex } from "./map-grid";
import { canvasTexture, seeded } from "./scene3d-common";
import type { DistanceDetail } from "./scene3d-distance";
import { limb, oak, oakProfile } from "./scene3d-oak";
import type { woodland } from "./scene3d-woodland";
import { lookParams, type SceneLook } from "./scene3d-look";

const tau = 2 * Math.PI;
const point = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
function endGrain() {
  const map = canvasTexture(256, 1, (ctx) => {
    ctx.fillStyle = "#e1b579";
    ctx.fillRect(0, 0, 256, 256);
    const random = seeded(1750);
    for (let r = 6; r < 130; r += 3 + random() * 5) {
      ctx.strokeStyle = r > 117 ? "#6c4930" : "#ac7447";
      ctx.lineWidth = r > 117 ? 6 : 0.8 + random();
      ctx.beginPath();
      for (let i = 0; i <= 96; i++) {
        const a = (tau * i) / 96,
          d = r * (1 + 0.021 * Math.sin(5 * a + r / 30) + 0.012 * Math.cos(9 * a));
        ctx.lineTo(125 + d * Math.cos(a), 130 + d * Math.sin(a));
      }
      ctx.stroke();
    }
    ctx.strokeStyle = "#755034";
    ctx.beginPath();
    ctx.moveTo(36, 38);
    ctx.lineTo(78, 89);
    ctx.lineTo(84, 91);
    ctx.lineTo(102, 119);
    ctx.stroke();
  });
  return new THREE.MeshStandardMaterial({ map, roughness: 0.86, side: THREE.DoubleSide });
}

// Close the actual ridged end ring so an angled or flared cut has no gaps.
function cap(tube: THREE.TubeGeometry, end: boolean) {
  const { radialSegments: sides, tubularSegments: steps } = tube.parameters;
  const start = end ? steps * (sides + 1) : 0;
  const disc = new THREE.CircleGeometry(1, sides);
  const centre = new THREE.Vector3(),
    v = new THREE.Vector3();
  for (let i = 0; i <= sides; i++) {
    v.fromBufferAttribute(tube.attributes.position, start + i);
    disc.attributes.position.setXYZ(i + 1, v.x, v.y, v.z);
    if (i < sides) centre.add(v);
  }
  centre.divideScalar(sides);
  disc.attributes.position.setXYZ(0, centre.x, centre.y, centre.z);
  disc.computeVertexNormals();
  return disc;
}

// The tile fixes the species and dimensions even when loading a save that
// contains only a stump. No extra state belongs in the homestead save.
export function timberModels(
  art: Awaited<ReturnType<typeof woodland>>,
  distance: DistanceDetail,
  sample: boolean,
) {
  const rings = endGrain();
  const pineBark = art.bark.clone();
  pineBark.color.setHex(0xb88968);
  wind(art.bark);
  wind(pineBark);
  wind(art.leaves);
  const cache = new Map<string, THREE.Group>();
  const crowns: THREE.Object3D[] = [];
  let leafy = true;
  function setLook(look: SceneLook) {
    const p = lookParams(look);
    leafy = p.leaves !== null;
    for (const crown of crowns) crown.visible = leafy;
    // The leaf atlas already contains green pigment. Warm it in autumn.
    art.leaves.color.setHex(look.season === "Autumn" && !sample ? 0xffb065 : 0xffffff);
    for (const bark of [art.bark, pineBark]) bark.roughness = p.wet > 0.3 ? 0.68 : 0.93;
  }
  const specimenAt = (tile: Point) =>
    sample && tile.x >= 5 && tile.x <= 12 && tile.y >= 1 && tile.y <= 5;
  const oakAt = (tile: Point) =>
    specimenAt(tile) || Math.abs(3 * tile.x + 5 * tile.y + tile.x * tile.y) % 7 === 2;
  function model(tile: Point, stage: Timber) {
    const key = `${plotIndex(tile)}-${stage}`;
    const existing = cache.get(key);
    if (existing) return existing;
    const specimen = specimenAt(tile);
    const broad = oakAt(tile);
    const random = seeded(plotIndex(tile) + 41);
    const scale = specimen ? 1 : 0.47 + random() * 0.1;
    const radius = broad ? oakProfile(tile).radius * scale : 0.061 + random() * 0.016;
    const bark = broad ? art.bark : pineBark;
    let root = new THREE.Group();
    root.position.set(tile.x + 0.5, 0, tile.y + (broad ? 0.5 : 0.72));
    if (broad && stage === "Tree") {
      root = oak(tile, bark, art.leaves, distance, scale);
      const crown = root.getObjectByName("Oak leaves");
      if (crown) {
        crowns.push(crown);
        crown.visible = leafy;
      }
    } else {
      const wood: THREE.BufferGeometry[] = [];
      const cuts: THREE.BufferGeometry[] = [];
      const height = 0.16 + random() * 0.045;
      const foot = point(0, -0.015, 0),
        cut = point(0, height, 0);
      const standing = stage === "Tree";
      const top = point(0.025 * (random() - 0.5), 1.1 * (0.93 + (plotIndex(tile) % 5) * 0.045), 0);
      const stem = limb(
        standing ? [foot, cut, top] : [foot, cut],
        radius * 1.18,
        standing ? 0.018 : radius,
        12,
      );
      wood.push(stem);
      for (let i = 0; i < 6; i++) {
        const a = (tau * i) / 6 + random() * 0.4;
        const reach = radius * (2.8 + random() * 1.6);
        const radial = (r: number, y: number) => point(r * Math.cos(a), y, r * Math.sin(a));
        wood.push(
          limb(
            [point(0, 0.085, 0), radial(reach * 0.45, 0.029), radial(reach, -0.018)],
            radius * 0.51,
            0.004,
            5,
          ),
        );
      }
      if (!standing) cuts.push(cap(stem, true));
      if (stage === "Felled") {
        const length = broad ? 0.83 : 0.76;
        const start = point(0.17, radius, -0.07),
          end = point(start.x + length, radius * 0.61, -0.07);
        const fallen = limb(
          [start, point(start.x + length * 0.47, radius, -0.06), end],
          radius,
          radius * 0.52,
          12,
        );
        wood.push(fallen);
        cuts.push(cap(fallen, false), cap(fallen, true));
        for (let i = 0; i < 4; i++) {
          const x = start.x + length * (0.32 + i * 0.16),
            side = i % 2 ? 1 : -1;
          const joint = point(x + 0.08, radius + 0.05, side * 0.09 - 0.07);
          wood.push(
            limb(
              [point(x, radius, -0.065), joint, point(x + 0.17, 0.035, side * 0.19 - 0.07)],
              radius * 0.31,
              0.009,
              6,
            ),
          );
          if (broad)
            wood.push(limb([joint, point(x + 0.21, 0.14, side * 0.13 - 0.07)], 0.014, 0.006, 5));
        }
      }
      root.add(new THREE.Mesh(mergeGeometries(wood), bark));
      if (cuts.length) root.add(new THREE.Mesh(mergeGeometries(cuts), rings));
    }
    root.userData.species = broad ? "oak" : "pine";
    root.userData.stage = stage;
    root.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.castShadow = node.receiveShadow = true;
        node.userData.tile = tile;
      }
    });
    cache.set(key, root);
    return root;
  }
  return { model, setLook, oakAt };
}
