import * as THREE from "three";
import { type Light, light as lightAt } from "./daylight";
import { seeded } from "./scene3d-common";
import { type LookParams, lookParams, type SceneLook } from "./scene3d-look";
import { COLS, LAND_ROWS } from "./world";

// --- Light -------------------------------------------------------------------------------
export function startLight(scene: THREE.Scene, look: SceneLook) {
  const sky = new THREE.Color(0xb9d3e3);
  scene.background = sky;
  const fog = new THREE.Fog(sky, 40, 110);
  scene.fog = fog;
  const hemisphere = new THREE.HemisphereLight(0xdfeaff, 0x4d5a35, 1.1);
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  // Concentrate texels on the playable forest and clearing, with room for tall
  // trees. A short depth range and small bias keep low logs attached to the ground.
  Object.assign(sun.shadow.camera, {
    left: -20,
    right: 20,
    top: 20,
    bottom: -20,
    near: 1,
    far: 75,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.00024;
  sun.shadow.normalBias = 0.012;
  sun.target.position.set(COLS / 2, 0, LAND_ROWS / 2);
  // The moon stands high in the south-east and lights the clearing a cold blue at night.
  const moon = new THREE.DirectionalLight(0x9fb6e6, 0);
  moon.position.set(COLS / 2 + 25, 45, LAND_ROWS / 2 + 30);
  moon.target = sun.target;
  scene.add(hemisphere, sun, sun.target, moon);

  // Stars on a dome beyond the fog, shown as night falls.
  const random = seeded(41);
  const starPositions: number[] = [];
  for (let i = 0; i < 700; i++) {
    const a = random() * Math.PI * 2,
      h = 0.08 + random() * 0.9;
    const r = 300 * Math.sqrt(1 - h * h);
    starPositions.push(COLS / 2 + Math.cos(a) * r, 300 * h, LAND_ROWS / 2 + Math.sin(a) * r);
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute("position", new THREE.Float32BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(
    starGeometry,
    new THREE.PointsMaterial({
      color: 0xe8eeff,
      size: 1.6,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      fog: false,
      depthWrite: false,
    }),
  );
  stars.visible = false;
  stars.frustumCulled = false;
  scene.add(stars);

  let params: LookParams = lookParams(look);
  const noon = new THREE.Color(),
    tint = new THREE.Color(),
    evening = new THREE.Color(0xe7b48a),
    night = new THREE.Color(0x111a28),
    coldSky = new THREE.Color(0xdbe8f5),
    nightFill = new THREE.Color(0x94aedc);
  let current: Light = lightAt(0, 0, "dawn");
  let last = "";
  /** Follow the clock: the sun crosses from east to west by the south, warming then dimming. */
  function set(light: Light) {
    current = light;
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
    // The season tints the sun; the evening warms it and night puts it out.
    tint.setHex(params.sun);
    sun.color.setRGB(tint.r, tint.g * (1 - light.glow * 0.25), tint.b * (1 - light.glow * 0.5));
    sun.intensity = (1.2 + 1.3 * height) * params.sunScale * (1 - 0.97 * light.dusk);
    // Cloud cover spreads and weakens direct shadows. At dusk let blue sky
    // fill and moonlight take over without losing the outlines of shaded walls.
    sun.shadow.radius = params.rain ? 3.5 : 1.8;
    sun.shadow.intensity = (params.rain ? 0.45 : 0.92) * (1 - light.dusk);
    moon.intensity = 0.67 * light.dusk;
    hemisphere.intensity = THREE.MathUtils.lerp(1.14 + 0.22 * height, 0.76, light.dusk);
    hemisphere.color.setHex(0xdfeaff).lerp(coldSky, params.cold * 0.6);
    hemisphere.color.lerp(nightFill, light.dusk);
    hemisphere.groundColor
      .setHex(params.snow > 0.5 ? 0xb4bdc6 : 0x958365)
      .lerp(nightFill, light.dusk * 0.55);
    noon.setHex(params.sky);
    sky
      .copy(noon)
      .lerp(evening, light.glow * 0.7 * (params.rain ? 0.3 : 1))
      .lerp(night, light.dusk);
    fog.color.copy(sky);
    fog.near = params.fogNear;
    fog.far = params.fogFar;
    stars.visible = light.dusk > 0.4 && !params.rain;
    (stars.material as THREE.PointsMaterial).opacity = Math.min(1, (light.dusk - 0.4) * 1.7);
    return true;
  }
  /** Change the sky, sun and fog for the season and weather. */
  function setLook(next: SceneLook) {
    params = lookParams(next);
    last = "";
    set(current);
  }
  return {
    set,
    setLook,
    sun,
    hemisphere,
    /** The light now, for tests. */
    look: () => ({
      sky: `#${sky.getHexString()}`,
      sun: Number(sun.intensity.toFixed(3)),
      moon: Number(moon.intensity.toFixed(3)),
      fill: hemisphere.intensity,
      shadowStrength: sun.shadow.intensity,
      shadowRadius: sun.shadow.radius,
      stars: stars.visible,
      glow: Number(current.glow.toFixed(3)),
      dusk: Number(current.dusk.toFixed(3)),
    }),
  };
}
