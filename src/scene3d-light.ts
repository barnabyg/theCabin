import * as THREE from "three";
import type { Light } from "./daylight";
import type { SceneLook } from "./scene3d-look";
import { COLS, LAND_ROWS } from "./world";

// --- Light -------------------------------------------------------------------------------
export function startLight(scene: THREE.Scene, _look: SceneLook) {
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
