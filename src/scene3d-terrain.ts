import * as THREE from "three";
import { forestDepth } from "./map-grid";
import { geometryOf, plane, seeded } from "./scene3d-common";
import type { DistanceDetail } from "./scene3d-distance";
import { foliageAtlas } from "./scene3d-foliage";
import { startGround } from "./scene3d-ground";
import { lookParams, type SceneLook } from "./scene3d-look";
import { broadleaf, detailMaterial, modelMaterials, pine3d } from "./scene3d-models";
import { riverGround } from "./scene3d-river";
import { COLS, LAND_ROWS } from "./world";

// The ground, hills and the forest around the clearing.

/** Forest height relative to a clearing pine: at the clearing's edge and deep in the woods. */
const edgeHeight = 2.5,
  forestHeight = 7;
export function buildTerrain(
  scene: THREE.Scene,
  anisotropy: number,
  look: SceneLook,
  detail: "full" | "low",
  distance: DistanceDetail,
) {
  const random = seeded(7);
  const ground = startGround(scene, anisotropy, detail === "full");
  const bank = LAND_ROWS;
  scene.add(plane(-80, -90, 96, bank, 0, ground.material));
  scene.add(riverGround(ground.material));

  const hillMaterial = new THREE.MeshLambertMaterial({ color: 0x46613f, flatShading: true });
  const hillShape = new THREE.IcosahedronGeometry(1, 2);
  for (let i = 0; i < 14; i++) {
    const hill = new THREE.Mesh(hillShape, hillMaterial);
    const angle = -Math.PI * 0.95 + (i / 13) * Math.PI * 0.9;
    hill.position.set(8 + Math.cos(angle) * 75, -4, -10 + Math.sin(angle) * 70);
    hill.scale.set(18 + random() * 14, 10 + random() * 12, 14 + random() * 10);
    scene.add(hill);
  }

  // The forest around the clearing: a few pine and broadleaf shapes, each drawn once for
  // every tree that uses it, turned, scaled and tinted per tree.
  // `s` is the height scale and `w` the spread, both relative to a clearing pine.
  type Tree = { x: number; z: number; s: number; w: number; broad: boolean };
  const trees: Tree[] = [];
  while (trees.length < 520) {
    const x = -40 + random() * 96,
      z = -45 + random() * (bank + 44);
    if (x > -forestDepth - 1 && x < COLS + forestDepth + 1 && z > -forestDepth - 1) continue;
    const n = trees.length;
    const broad = random() < 0.13;
    const variation = (0.85 + (n % 10) * 0.04) * (0.93 + (n % 5) * 0.045);
    // The clearing's own trees stay small so the 16 x 7 tiles stay usable (#79). The forest
    // beyond grows to real height, about 15-20 m (7-10 tiles), from a younger edge.
    const outside = Math.max(-3 - x, x - (COLS + 3), -4 - z, 0);
    const height = edgeHeight + (forestHeight - edgeHeight) * Math.min(1, outside / 8);
    const s = variation * height;
    // Tall pines are slender; broadleaves spread wider.
    trees.push({ x, z, s, w: s * (broad ? 0.7 : 0.5), broad });
  }
  ground.setForest(trees);
  const leafMaterial = new THREE.MeshLambertMaterial({ color: 0x5f8a3c, vertexColors: true });
  // Leaf cards: the leaves of the foliage atlas, in the season's leaf colour.
  const leafCardMaterial = new THREE.MeshLambertMaterial({
    color: 0x5f8a3c,
    vertexColors: true,
    side: THREE.DoubleSide,
    map: foliageAtlas(),
    alphaTest: 0.42,
    alphaToCoverage: true,
  });
  const kinds: {
    geometry: THREE.BufferGeometry;
    material: THREE.Material | THREE.Material[];
    list: Tree[];
    crown?: boolean;
    far?: THREE.BufferGeometry;
    outer?: THREE.BufferGeometry;
  }[] = [];
  for (let v = 0; v < 3; v++) {
    // Undo the variant's own size so every instance scales from one height.
    const geometry = geometryOf([pine3d(0, 0, v * 5, detail)]).scale(1 / 0.93, 1 / 0.93, 1 / 0.93);
    kinds.push({
      geometry,
      material: modelMaterials(geometry),
      far:
        detail === "full"
          ? geometryOf([pine3d(0, 0, v * 5, "middle")]).scale(1 / 0.93, 1 / 0.93, 1 / 0.93)
          : undefined,
      outer:
        detail === "full"
          ? geometryOf([pine3d(0, 0, v * 5, "far")]).scale(1 / 0.93, 1 / 0.93, 1 / 0.93)
          : undefined,
      list: trees.filter((t, i) => !t.broad && i % 3 === v),
    });
    const { wood, crown } = broadleaf(v + 3, detail);
    const list = trees.filter((t, i) => t.broad && i % 3 === v);
    kinds.push({ geometry: geometryOf([wood]), material: detailMaterial, list });
    const crownGeometry = geometryOf([crown]);
    kinds.push({
      geometry: crownGeometry,
      material: crownGeometry.groups.length ? [leafMaterial, leafCardMaterial] : leafMaterial,
      list,
      crown: true,
    });
  }
  const matrix = new THREE.Matrix4(),
    turn = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0),
    at = new THREE.Vector3(),
    size = new THREE.Vector3(),
    tint = new THREE.Color();
  const crowns: THREE.InstancedMesh[] = [];
  for (const { geometry, material, list, crown, far, outer } of kinds) {
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    const tone = seeded(list.length + 3);
    for (const [i, tree] of list.entries()) {
      turn.setFromAxisAngle(up, tree.x * 7.1 + tree.z * 3.3);
      matrix.compose(at.set(tree.x, 0, tree.z), turn, size.set(tree.w, tree.s, tree.w));
      mesh.setMatrixAt(i, matrix);
      const v = 0.82 + tone() * 0.3;
      tint.setRGB(v * (0.94 + tone() * 0.1), v, v * (0.9 + tone() * 0.14));
      mesh.setColorAt(i, tint);
    }
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    if (far) distance.split(scene, mesh, far, modelMaterials(far), outer);
    if (crown) {
      mesh.computeBoundingSphere();
      crowns.push(mesh);
    }
  }

  /** Dress the ground, hills and broadleaf crowns for the season and weather. */
  function setLook(look: SceneLook) {
    const params = lookParams(look);
    ground.setLook(params);
    hillMaterial.color.setHex(params.hills);
    // Instance order follows seeded forest placement, so individual trees
    // lose their crowns on different dates and return identically on reload.
    for (const crown of crowns) {
      crown.count = Math.round(crown.instanceMatrix.count * params.canopy);
      crown.visible = crown.count > 0;
    }
    if (params.leaves !== null) {
      leafMaterial.color.setHex(params.leaves);
      leafCardMaterial.color.setHex(params.leaves);
    }
  }
  setLook(look);
  return {
    setLook,
    look: () => ({
      ...ground.look(),
      hills: `#${hillMaterial.color.getHexString()}`,
      crowns: crowns.reduce((n, c) => n + c.count, 0),
      leaves: crowns.some((c) => c.visible) ? `#${leafMaterial.color.getHexString()}` : null,
    }),
    ground,
    detail: () => ({
      ...ground.detail(),
      forest: trees.length,
      broadleaves: trees.filter((t) => t.broad).length,
    }),
  };
}
