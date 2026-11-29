import * as THREE from "three";
import { footprint } from "./cabin";
import type { Mesh } from "./map-mesh";
import { pine } from "./map-models";
import {
  canvasTexture,
  geometryOf,
  groundMark,
  marks,
  plane,
  seeded,
  solid,
} from "./scene3d-common";
import type { SceneLook } from "./scene3d-look";
import { COLS, LAND_ROWS, openSite, wooded } from "./world";

// The ground, grid, site marks, hills and the forest around the clearing.
export function buildTerrain(scene: THREE.Scene, anisotropy: number, _look: SceneLook) {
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
  const tiled = (texture: THREE.Texture, w: number, h: number, tilesPerRepeat: number) => {
    const t = texture.clone();
    t.repeat.set(w / tilesPerRepeat, h / tilesPerRepeat);
    return new THREE.MeshLambertMaterial({ map: t });
  };
  const bank = LAND_ROWS;
  scene.add(plane(-80, -90, 96, bank, 0, tiled(grass, 176, 90 + bank, 3)));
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
  /** Apply the season's look; the seasons ticket fills in snow and colour. */
  function setLook(look: SceneLook) {
    void look;
  }
  return { setLook };
}
