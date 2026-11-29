import * as THREE from "three";
import { seeded } from "./scene3d-common";

// The river's water surface: a small shader over a flat strip. Two scrolling layers of a
// procedural normal map make the ripples; the sky is reflected by Fresnel, the sun leaves
// glints, and the water clears to nothing where the riverbed rises to the bank.

/** A tileable ripple normal map, built once from a sum of integer-frequency waves. */
function rippleTexture() {
  const size = 128;
  const random = seeded(29);
  const waves = Array.from({ length: 26 }, () => {
    const fx = Math.round((random() - 0.5) * 7),
      fy = Math.round((random() - 0.5) * 16);
    const f = Math.hypot(fx, fy) || 1;
    return { fx: fx || 1, fy, a: 1 / f, phase: random() * Math.PI * 2 };
  });
  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let h = 0;
      for (const w of waves)
        h += w.a * Math.sin(((w.fx * x + w.fy * y) / size) * Math.PI * 2 + w.phase);
      height[y * size + x] = h;
    }
  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const dx = at(x + 1, y) - at(x - 1, y),
        dy = at(x, y + 1) - at(x, y - 1);
      const n = new THREE.Vector3(-dx, -dy, 1.2).normalize();
      const i = (y * size + x) * 4;
      data[i] = (n.x * 0.5 + 0.5) * 255;
      data[i + 1] = (n.y * 0.5 + 0.5) * 255;
      data[i + 2] = (n.z * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

const vertexShader = /* glsl */ `
attribute float depth;
varying float vDepth;
varying vec3 vWorld;
#include <fog_pars_vertex>
void main() {
  vDepth = depth;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const fragmentShader = /* glsl */ `
uniform sampler2D ripples;
uniform float time;
uniform float strength;
uniform float ice;
uniform float light;
uniform vec3 sunDir;
uniform vec3 sunColor;
uniform vec3 sky;
uniform vec3 shallow;
uniform vec3 deep;
varying float vDepth;
varying vec3 vWorld;
#include <common>
#include <fog_pars_fragment>
void main() {
  vec2 p = vWorld.xz;
  // The river runs east: two layers drift downstream at different speeds and angles.
  vec2 a = texture2D(ripples, p * 0.23 + vec2(time * 0.06, time * 0.011)).xy * 2.0 - 1.0;
  vec2 b = texture2D(ripples, p * vec2(0.41, 0.37) + vec2(time * 0.11, -time * 0.017)).xy * 2.0 - 1.0;
  vec3 view = cameraPosition - vWorld;
  float dist = length(view);
  vec3 V = view / dist;
  // Fade the ripples with distance so the far river doesn't shimmer.
  float s = strength / (1.0 + dist * 0.035);
  // Fine wavelets for close views, gone before they would alias.
  vec2 c = texture2D(ripples, p * 1.7 + vec2(time * 0.3, time * 0.04)).xy * 2.0 - 1.0;
  vec2 n = (a + b * 0.7 + c * 0.6 * (1.0 - smoothstep(3.0, 18.0, dist))) * s;
  vec3 N = normalize(vec3(n.x, 1.0, n.y));
  float cosi = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = 0.02 + 0.98 * pow(1.0 - cosi, 5.0);
  vec3 R = reflect(-V, N);
  vec3 zenith = sky * vec3(0.62, 0.78, 1.0);
  vec3 reflected = 0.82 * mix(sky, zenith, clamp(R.y, 0.0, 1.0));
  float deepness = smoothstep(0.02, 0.5, vDepth);
  // Shade each ripple against flat water so they read even from straight above.
  float lit = clamp(1.0 + 2.6 * (dot(N, sunDir) - sunDir.y), 0.5, 1.6);
  vec3 body = mix(shallow, deep, deepness) * light * lit;
  // Frozen: a pale, milky sheet with frost in the hollows.
  if (ice > 0.0) {
    float frost = texture2D(ripples, p * 0.9).x;
    vec3 iceBody = mix(vec3(0.62, 0.72, 0.78), vec3(0.86, 0.9, 0.93), frost) * light * lit;
    body = mix(body, iceBody, ice);
  }
  vec3 color = mix(body, reflected, fresnel * (1.0 - 0.5 * ice));
  float glint = pow(max(dot(R, sunDir), 0.0), mix(500.0, 40.0, ice));
  color += sunColor * glint * mix(5.0, 0.5, ice);
  // Clear in the shallows so the bed shows, near-opaque over the deep middle.
  float alpha = mix(0.0, 0.93, smoothstep(0.0, 0.48, vDepth));
  alpha = max(alpha, fresnel * smoothstep(0.0, 0.06, vDepth));
  // A thin broken line of foam where the water laps the stones.
  float lap = smoothstep(0.0, 0.008, vDepth) * (1.0 - smoothstep(0.02, 0.06, vDepth));
  // Sampled only along the edge, with gradients taken outside the branch.
  vec2 px = dFdx(p), py = dFdy(p);
  if (lap > 0.0 && ice < 1.0) {
    vec2 s1 = vec2(1.7, 3.1), s2 = vec2(2.9, 2.3);
    float f1 = textureGrad(ripples, p * s1 + vec2(time * 0.09, 0.0), px * s1, py * s1).x;
    float f2 = textureGrad(ripples, p * s2 - vec2(time * 0.05, time * 0.03), px * s2, py * s2).y;
    float broken = smoothstep(0.3, 0.5, f1 * f2);
    float foam = lap * broken * (1.0 - ice);
    color = mix(color, vec3(0.9, 0.92, 0.9) * light, foam * 0.7);
    alpha = max(alpha, foam * 0.6);
  }
  alpha = mix(alpha, 0.92 * smoothstep(0.0, 0.03, vDepth), ice);
  gl_FragColor = vec4(color, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

export type WaterUniforms = {
  ripples: { value: THREE.Texture };
  time: { value: number };
  strength: { value: number };
  ice: { value: number };
  light: { value: number };
  sunDir: { value: THREE.Vector3 };
  sunColor: { value: THREE.Color };
  sky: { value: THREE.Color };
  shallow: { value: THREE.Color };
  deep: { value: THREE.Color };
};

export function waterMaterial() {
  const uniforms: WaterUniforms = {
    ripples: { value: rippleTexture() },
    time: { value: 0 },
    strength: { value: 0.35 },
    ice: { value: 0 },
    light: { value: 1 },
    sunDir: { value: new THREE.Vector3(0, 1, 0.3).normalize() },
    sunColor: { value: new THREE.Color(1, 0.95, 0.85) },
    sky: { value: new THREE.Color(0xb9d3e3) },
    shallow: { value: new THREE.Color(0x6f8a6c) },
    deep: { value: new THREE.Color(0x1e4248) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    fog: true,
  });
  // Keep our own uniform objects (merge clones them) so the river can update them in place.
  Object.assign(material.uniforms, uniforms);
  return { material, uniforms };
}
