import * as THREE from "three";
import { canvasTexture, plane, seeded } from "./scene3d-common";
import type { SceneLook } from "./scene3d-look";
import { LAND_ROWS } from "./world";

// The river south of the clearing: pebble banks, the riverbed and the water.
export function startRiver(scene: THREE.Scene, anisotropy: number, _look: SceneLook) {
  const random = seeded(11);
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
  /** Advance the water; returns true while it needs more frames. */
  function animate(dt: number) {
    void dt;
    return false;
  }
  /** Apply the season's look; the seasons ticket fills in ice and colour. */
  function setLook(look: SceneLook) {
    void look;
  }
  return { animate, setLook };
}
