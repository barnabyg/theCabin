import * as THREE from "three";
import { footprint } from "./cabin";
import { geometryOf, groundMark, marks, plane, seeded } from "./scene3d-common";
import { startGround } from "./scene3d-ground";
import { lookParams, type SceneLook } from "./scene3d-look";
import { broadleaf, detailMaterial, pine3d } from "./scene3d-models";
import { COLS, LAND_ROWS, openSite, wooded } from "./world";

// The ground, grid, site marks, hills and the forest around the clearing.
export function buildTerrain(
  scene: THREE.Scene,
  anisotropy: number,
  look: SceneLook,
  detail: "full" | "low" = "full",
) {
  const random = seeded(7);
  const ground = startGround(scene, anisotropy, detail === "full");
  const bank = LAND_ROWS;
  scene.add(plane(-80, -90, 96, bank, 0, ground.material));
  scene.add(plane(-80, bank + 9.1, 96, 60, 0, ground.material));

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
  const gridMaterial = new THREE.LineBasicMaterial({
    color: 0x2c2c18,
    transparent: true,
    opacity: 0.35,
  });
  scene.add(new THREE.LineSegments(gridGeometry, gridMaterial));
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

  // The forest around the clearing: a few pine and broadleaf shapes, each drawn once for
  // every tree that uses it, turned, scaled and tinted per tree.
  type Tree = { x: number; z: number; s: number; broad: boolean };
  const trees: Tree[] = [];
  while (trees.length < 520) {
    const x = -40 + random() * 96,
      z = -45 + random() * (bank + 44);
    if (x > -3 && x < COLS + 3 && z > -4) continue;
    const n = trees.length;
    // As tall as the canvas view's pines: their size times the forest's spread.
    const s = (0.85 + (n % 10) * 0.04) * (0.93 + (n % 5) * 0.045);
    trees.push({ x, z, s, broad: random() < 0.13 });
  }
  ground.setForest(trees);
  const leafMaterial = new THREE.MeshLambertMaterial({ color: 0x5f8a3c, vertexColors: true });
  const kinds: { geometry: THREE.BufferGeometry; material: THREE.Material; list: Tree[] }[] = [];
  for (let v = 0; v < 3; v++) {
    // Undo the variant's own size so every instance scales from one height.
    const geometry = geometryOf([pine3d(0, 0, v * 5, detail === "full" ? 5 : 3)]).scale(
      1 / 0.93,
      1 / 0.93,
      1 / 0.93,
    );
    kinds.push({
      geometry,
      material: detailMaterial,
      list: trees.filter((t, i) => !t.broad && i % 3 === v),
    });
    const { wood, crown } = broadleaf(v + 3);
    const list = trees.filter((t, i) => t.broad && i % 3 === v);
    kinds.push({ geometry: geometryOf([wood]), material: detailMaterial, list });
    kinds.push({ geometry: geometryOf([crown]), material: leafMaterial, list });
  }
  const matrix = new THREE.Matrix4(),
    turn = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0),
    at = new THREE.Vector3(),
    size = new THREE.Vector3(),
    tint = new THREE.Color();
  const crowns: THREE.InstancedMesh[] = [];
  for (const { geometry, material, list } of kinds) {
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    const tone = seeded(list.length + 3);
    for (const [i, tree] of list.entries()) {
      turn.setFromAxisAngle(up, tree.x * 7.1 + tree.z * 3.3);
      matrix.compose(at.set(tree.x, 0, tree.z), turn, size.setScalar(tree.s));
      mesh.setMatrixAt(i, matrix);
      const v = 0.82 + tone() * 0.3;
      tint.setRGB(v * (0.94 + tone() * 0.1), v, v * (0.9 + tone() * 0.14));
      mesh.setColorAt(i, tint);
    }
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    if (material === leafMaterial) crowns.push(mesh);
  }

  /** Dress the ground, hills and broadleaf crowns for the season and weather. */
  function setLook(look: SceneLook) {
    const params = lookParams(look);
    ground.setLook(params);
    hillMaterial.color.setHex(params.hills);
    // On snow the grid would stand out, so it fades.
    gridMaterial.opacity = 0.35 - params.snow * 0.2;
    for (const crown of crowns) crown.visible = params.leaves !== null;
    if (params.leaves !== null) leafMaterial.color.setHex(params.leaves);
  }
  setLook(look);
  return {
    setLook,
    look: () => ({
      ...ground.look(),
      hills: `#${hillMaterial.color.getHexString()}`,
      leaves: crowns[0]?.visible ? `#${leafMaterial.color.getHexString()}` : null,
    }),
    ground,
    detail: () => ({
      ...ground.detail(),
      forest: trees.length,
      broadleaves: trees.filter((t) => t.broad).length,
    }),
  };
}
