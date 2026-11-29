import * as THREE from "three";
import { canvasTexture, seeded } from "./scene3d-common";
import type { SceneLook } from "./scene3d-look";
import { waterMaterial } from "./scene3d-water";
import { LAND_ROWS } from "./world";

export interface RiverOptions {
  /** Ask the scene for another frame. */
  invalidate: () => void;
  /** Software WebGL: the water moves only when something else redraws the scene. */
  software: boolean;
}

const WATER_LEVEL = -0.1;
const WIDTH = 9.14; // from the north bank's grass edge to the south bank's
/**
 * Half the river's cross-section, from the north grass edge to the middle: offset south of
 * the bank, height, and shade (1 dry stone, lower for wet stone and the dark middle).
 */
const HALF: [number, number, number][] = [
  [-0.02, -0.006, 1],
  [0.38, -0.04, 0.96],
  [0.6, -0.075, 0.66],
  [0.72, -0.1, 0.6],
  [1.0, -0.19, 0.55],
  [1.6, -0.4, 0.42],
  [2.6, -0.55, 0.3],
  [WIDTH / 2 - 0.02, -0.62, 0.24],
];
const PROFILE = [
  ...HALF,
  ...HALF.slice(0, -1)
    .reverse()
    .map(([d, y, s]): [number, number, number] => [WIDTH - 0.04 - d, y, s]),
];
const WEST = -80,
  EAST = 96;

/** Water colours, from a clear summer river to a cold grey one. */
const colours = {
  clear: { shallow: new THREE.Color(0x6f8a6c), deep: new THREE.Color(0x1e4248) },
  grey: { shallow: new THREE.Color(0x6e746e), deep: new THREE.Color(0x283338) },
};

// The river south of the clearing: pebble banks sloping into the riverbed, and the water.
export function startRiver(
  scene: THREE.Scene,
  anisotropy: number,
  look: SceneLook,
  options: RiverOptions,
) {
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
  const bank = LAND_ROWS;

  // One sheet of stones from bank to bank: dry above the waterline, dark where wet, and
  // silted and darker towards the deep middle. The water fades out where it meets it.
  const positions: number[] = [],
    colors: number[] = [],
    uvs: number[] = [];
  const silt = new THREE.Color(0x6d6550),
    shade = new THREE.Color();
  for (let i = 1; i < PROFILE.length; i++) {
    const rows = [PROFILE[i - 1], PROFILE[i]];
    const corner = (x: number, row: number) => {
      const [d, y, s] = rows[row];
      const z = bank + d;
      positions.push(x, y, z);
      // Below the waterline the stones blend into silt.
      shade.setRGB(1, 1, 1).lerp(silt, y < WATER_LEVEL ? 0.6 : 0);
      colors.push(shade.r * s, shade.g * s, shade.b * s);
      uvs.push(x / 1.2, z / 1.2);
    };
    corner(WEST, 0);
    corner(WEST, 1);
    corner(EAST, 1);
    corner(WEST, 0);
    corner(EAST, 1);
    corner(EAST, 0);
  }
  const bedGeometry = new THREE.BufferGeometry();
  bedGeometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  bedGeometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  bedGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  bedGeometry.computeVertexNormals();
  const riverbed = new THREE.Mesh(
    bedGeometry,
    new THREE.MeshLambertMaterial({ map: pebbles, vertexColors: true, side: THREE.DoubleSide }),
  );
  riverbed.receiveShadow = true;
  scene.add(riverbed);

  // The water: a flat strip between the waterlines, each row knowing the depth beneath it.
  // It comes in short reaches so the camera culls those out of view.
  const wet = PROFILE.filter(([, y]) => y <= WATER_LEVEL + 1e-6);
  const { material, uniforms } = waterMaterial();
  const REACH = 16;
  for (let west = WEST; west < EAST; west += REACH) {
    const east = Math.min(EAST, west + REACH);
    const wPositions: number[] = [],
      depths: number[] = [];
    for (let i = 1; i < wet.length; i++) {
      const rows = [wet[i - 1], wet[i]];
      const corner = (x: number, row: number) => {
        const [d, y] = rows[row];
        wPositions.push(x, WATER_LEVEL, bank + d);
        depths.push(Math.max(0, WATER_LEVEL - y));
      };
      corner(west, 0);
      corner(west, 1);
      corner(east, 1);
      corner(west, 0);
      corner(east, 1);
      corner(east, 0);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(wPositions, 3));
    geometry.setAttribute("depth", new THREE.Float32BufferAttribute(depths, 1));
    geometry.computeBoundingSphere();
    const water = new THREE.Mesh(geometry, material);
    water.name = "river water";
    // Only frames that actually draw some water ask for the next one.
    water.onBeforeRender = () => wake();
    scene.add(water);
  }

  // --- Light: follow the scene's sun, sky and hemisphere ---------------------------------
  let sun: THREE.DirectionalLight | undefined, hemisphere: THREE.HemisphereLight | undefined;
  function followLight() {
    if (!sun || !hemisphere)
      scene.traverse((o) => {
        if (o instanceof THREE.DirectionalLight) sun = o;
        if (o instanceof THREE.HemisphereLight) hemisphere = o;
      });
    if (scene.background instanceof THREE.Color) uniforms.sky.value.copy(scene.background);
    if (sun) {
      uniforms.sunDir.value.subVectors(sun.position, sun.target.position).normalize();
      uniforms.sunColor.value.copy(sun.color).multiplyScalar(sun.intensity * 0.4);
    }
    if (sun && hemisphere)
      uniforms.light.value = Math.min(1.2, hemisphere.intensity * 0.55 + sun.intensity * 0.18);
  }

  // --- Motion ----------------------------------------------------------------------------
  // The scene renders on demand, so the water asks for its own frames, at most 30 a second,
  // while it is on screen and not frozen. On software WebGL it waits for other redraws.
  // The wait plus the wait for the next display refresh comes to about 1/30 s at 60 Hz.
  const FRAME_MS = 20;
  let time = 0,
    clock = 0,
    timer = 0,
    frozen = false,
    loop = !options.software,
    grey = 0,
    frames = 0;
  function animate(_dt?: number) {
    frames++;
    const now = performance.now();
    const step = clock ? Math.min(0.1, (now - clock) / 1000) : 0;
    clock = now;
    if (!frozen) time += step;
    uniforms.time.value = time;
    followLight();
    // The water paces itself through wake(); it never holds the scene's loop open.
    return false;
  }
  function wake() {
    if (loop && !frozen && !timer && document.visibilityState === "visible")
      timer = window.setTimeout(() => {
        timer = 0;
        options.invalidate();
      }, FRAME_MS);
  }
  document.addEventListener("visibilitychange", options.invalidate);

  /** Colder and greyer in autumn, rain and the cold spell; iced over in winter. */
  function setLook(next: SceneLook) {
    const winter = next.season === "Winter";
    grey =
      winter || next.weather !== "Clear" || next.season === "Thaw"
        ? 1
        : next.season === "Autumn"
          ? 0.45
          : 0;
    uniforms.shallow.value.copy(colours.clear.shallow).lerp(colours.grey.shallow, grey);
    uniforms.deep.value.copy(colours.clear.deep).lerp(colours.grey.deep, grey);
    uniforms.ice.value = winter ? 1 : 0;
    uniforms.strength.value = winter ? 0.08 : next.weather === "Rain" ? 0.55 : 0.35;
    frozen = winter;
  }
  setLook(look);

  /** Test hook: the water's clock and look, and switching its own frame loop on or off. */
  const hook = {
    state: () => ({
      time,
      frames,
      frozen,
      ice: uniforms.ice.value,
      grey,
      light: uniforms.light.value,
      running: loop && !frozen,
    }),
    run(on: boolean) {
      loop = on;
      options.invalidate();
    },
    look(next: SceneLook) {
      setLook(next);
      options.invalidate();
    },
  };
  return { animate, setLook, hook };
}
