import * as THREE from "three";
import { seeded } from "./scene3d-common";
import { lookParams, type SceneLook } from "./scene3d-look";
import { COLS, LAND_ROWS } from "./world";

// Rain over the clearing on the autumn rain day: slanted streaks that fall and wrap round.
// The vertex shader moves them, so a frame costs one uniform. Software WebGL draws the
// streaks still, so a rainy scene does not keep a CPU renderer busy.

const top = 9,
  length = 0.32,
  speed = 7;

export function startWeather(scene: THREE.Scene, software: boolean) {
  const random = seeded(53);
  const count = 3500;
  const positions = new Float32Array(count * 6),
    heads = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const x = -10 + random() * (COLS + 20),
      y = random() * top,
      z = -10 + random() * (LAND_ROWS + 16);
    positions.set([x, y, z, x, y, z], i * 6);
    heads[i * 2 + 1] = 1;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("head", new THREE.BufferAttribute(heads, 1));
  const time = { value: 0 };
  const material = new THREE.LineBasicMaterial({
    color: 0xb8c6d0,
    transparent: true,
    opacity: 0.5,
    depthWrite: false,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rainTime = time;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float head;\nuniform float rainTime;",
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
float size = .55 + .45 * fract(position.x * 13.71 + position.z * 9.13);
float height = mod(position.y - rainTime * ${speed.toFixed(1)} * size, ${top.toFixed(1)});
transformed.y = height + head * ${length} * size;
transformed.x += transformed.y * .16;`,
      );
  };
  const rain = new THREE.LineSegments(geometry, material);
  rain.frustumCulled = false;
  rain.visible = false;
  rain.renderOrder = 3;
  scene.add(rain);

  /** Let the rain fall; returns whether it needs another frame. */
  function animate(dt: number) {
    if (!rain.visible || software) return false;
    time.value = (time.value + dt) % 1000;
    return true;
  }
  function setLook(look: SceneLook) {
    rain.visible = lookParams(look).rain;
  }
  return {
    setCount(count: number) {
      geometry.setDrawRange(0, count * 2);
    },
    count: () => geometry.drawRange.count / 2,
    animate,
    setLook,
    look: () => ({ rain: rain.visible }),
  };
}
