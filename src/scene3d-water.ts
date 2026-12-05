import * as THREE from "three";
import { seeded } from "./scene3d-common";
import { snowNoise } from "./scene3d-snow";

// The river's water surface: a small shader over a flat sheet. Layers of a procedural normal
// map make the ripples, stretched and carried downstream faster mid-channel than at the
// edges; the sky is reflected by Fresnel, the sun leaves glints, the colour follows the
// depth of the bed, and the water clears to nothing where the bed rises to the bank.
// A second small shader draws the white water breaking around rocks.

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
  // Store hairline fractures in the spare alpha channel. The gap between
  // the nearest two seeds vanishes at a plate boundary. Wrap the distances
  // so the lines meet seamlessly at the edges of the texture.
  const seeds = Array.from({ length: 19 }, () => [random(), random()]);
  function fracture(u: number, v: number) {
    let first = Infinity,
      second = Infinity;
    for (const [x, y] of seeds) {
      const dx = u - x - Math.round(u - x),
        dy = v - y - Math.round(v - y);
      const d = dx * dx + dy * dy;
      if (d < first) {
        second = first;
        first = d;
      } else if (d < second) second = d;
    }
    return Math.max(0, 1 - 80 * (Math.sqrt(second) - Math.sqrt(first)));
  }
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
      data[i + 3] = Math.round(255 * fracture(x / size, y / size));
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
attribute vec2 flow;
varying float vDepth;
varying vec2 vFlow;
varying vec3 vWorld;
#include <fog_pars_vertex>
void main() {
  vDepth = depth;
  vFlow = flow;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const fragmentShader = /* glsl */ `
${snowNoise}
uniform sampler2D ripples;
uniform float time;
uniform float strength;
uniform float ice;
uniform float light;
uniform vec3 sunDir;
uniform vec3 sunColor;
uniform vec3 sky;
uniform sampler2D panorama;
uniform bool reflectWoodland;
uniform vec3 shallow;
uniform vec3 deep;
varying float vDepth;
// The distance across the channel from its deep line, and how fast the water runs there.
varying vec2 vFlow;
varying vec3 vWorld;
#include <common>
#include <fog_pars_fragment>
void main() {
  vec2 p = vWorld.xz;
  float speed = vFlow.y;
  // Along and across the channel, so the ripples follow the bends.
  vec2 q = vec2(vWorld.x, vFlow.x);
  // The current runs east, fastest mid-channel. A drift that differs from row to row would
  // shear the ripples apart over time, so two phases of a short drift cross-fade instead.
  float phase = time * 0.32;
  float t0 = fract(phase), t1 = fract(phase + 0.5);
  float w = abs(t0 * 2.0 - 1.0);
  float drift = speed * 1.6;
  // Ripples stretched downstream read as current.
  vec2 stretch = vec2(0.13, 0.45);
  vec2 a0 = texture2D(ripples, (q - vec2(t0 * drift, 0.0)) * stretch).xy * 2.0 - 1.0;
  vec2 a1 = texture2D(ripples, (q - vec2(t1 * drift, 0.0)) * stretch + vec2(0.37, 0.61)).xy * 2.0 - 1.0;
  vec2 a = mix(a0, a1, w);
  vec2 b = texture2D(ripples, p * vec2(0.41, 0.37) - vec2(time * 0.05, time * 0.012)).xy * 2.0 - 1.0;
  vec3 view = cameraPosition - vWorld;
  float dist = length(view);
  vec3 V = view / dist;
  // Fade the ripples with distance so the far river doesn't shimmer; calmer at the edges.
  float s = strength * mix(0.55, 1.15, speed) / (1.0 + dist * 0.035);
  // Fine wavelets for close views, gone before they would alias.
  vec2 c=vec2(0.0);
  if(reflectWoodland)c=texture2D(ripples,p*1.7-vec2(time*0.3*speed,time*0.04)).xy*2.0-1.0;
  vec2 n = (a * vec2(1.4, 0.8) + b * 0.55 + c * 0.6 * (1.0 - smoothstep(3.0, 18.0, dist))) * s;
  // Fast water breaks through first. Static bands follow the actual
  // bends and shallows, leaving ragged shelves attached to the banks.
  float sheet = 0.0, frost = 0.0, seam = 0.0;
  if (ice > 0.0) {
    vec2 ridges = texture2D(ripples, p * vec2(.21, .33)).xy;
    float driftIce = snowDrift(p * 1.7);
    frost = .62 * driftIce + .38 * snowDrift(p * 18.0);
    float exposure = .60 * speed + .20 * smoothstep(.04, .57, vDepth)
                   + .14 * ridges.y + .06 * frost;
    sheet = smoothstep(-.024, .024, ice - exposure + .025);
    // Interrupt the faults under drifts. Mip filtering softens narrow lines
    // at clearing distance without adding geometry or a texture binding.
    vec2 faults = p * vec2(.18, .24) + .012 * ridges + .023 * driftIce;
    seam = texture2D(ripples, faults).a;
    seam *= .62 * smoothstep(.40, .68, ridges.y) * (1.0 - smoothstep(5., 21., dist));
    n = mix(n, (ridges - .5) * .085, sheet);
  }
  vec3 N = normalize(vec3(n.x, 1.0, n.y));
  float cosi = clamp(dot(N, V), 0.0, 1.0);
  float fresnel = 0.02 + 0.98 * pow(1.0 - cosi, 5.0);
  vec3 R = reflect(-V, N);
  vec3 zenith = sky * vec3(0.62, 0.78, 1.0);
  vec3 reflected = 0.82 * mix(sky, zenith, clamp(R.y, 0.0, 1.0));
  if(reflectWoodland){
    vec2 east=normalize(sunDir.xz);
    float angle=atan(dot(R.xz,vec2(-east.y,east.x)),dot(R.xz,east));
    vec2 uv=vec2(0.5+angle/6.2831853,0.5+asin(clamp(R.y,-1.0,1.0))/3.1415927);
    vec3 grove=texture2D(panorama,uv).rgb;
    reflected=mix(reflected,grove*(0.12*light+0.88*sky),0.76);
  }
  // The colour deepens over the pools and pales over the bars, following the bed.
  float deepness = smoothstep(0.03, 0.6, vDepth);
  // Shade each ripple against flat water so they read even from straight above.
  float lit = clamp(1.0 + 2.6 * (dot(N, sunDir) - sunDir.y), 0.5, 1.6);
  vec3 body = mix(shallow, deep, deepness) * light * lit;
  // Pale streaks of broken water drawn out by the current, strongest where it is fast and
  // shallow, as over a riffle.
  float streak = smoothstep(0.25, 0.75, mix(a0.x, a1.x, w) * 0.5 + 0.5 + b.y * 0.2);
  float rough = streak * speed * speed * (0.35 + 0.65 * (1.0 - smoothstep(0.15, 0.5, vDepth)));
  body = mix(body, vec3(0.78, 0.84, 0.84) * light, rough * 0.2 * (1.0 - sheet) / (1.0 + dist * 0.02));
  // Frozen: a pale, milky sheet with frost in the hollows.
  if (sheet > 0.0) {
    vec3 iceBody = mix(vec3(.065, .145, .20), vec3(.36, .52, .61), frost);
    float bankSnow = smoothstep(.34, .72, ice * .30 + frost * .56 - deepness * .39);
    iceBody = mix(iceBody, vec3(.81, .87, .92), max(bankSnow, seam));
    // Ice picks up the same blue skylight as snow at dusk.
    vec3 iceLight = mix(vec3(.20, .31, .51), vec3(1.), smoothstep(.5, 1., light));
    body = mix(body, iceBody * iceLight * light * lit, sheet);
  }
  vec3 color = mix(body, reflected, fresnel * (1.0 - 0.5 * sheet));
  float glint = pow(max(dot(R, sunDir), 0.0), mix(500.0, 40.0, sheet));
  color += sunColor * glint * mix(5.0, 0.5, sheet);
  // Clear in the shallows so the bed shows, near-opaque over the deep middle.
  // Longer sight lines through water absorb more light. Small changes in
  // apparent depth travel with the current and break up the shallow bars.
  float path=vDepth/max(0.42,cosi);
  float rippleDepth=path*(1.0+0.12*a.x+0.08*b.y);
  float alpha=0.94*(1.0-exp(-4.7*max(0.0,rippleDepth)));
  alpha = max(alpha, fresnel * smoothstep(0.0, 0.06, vDepth));
  alpha = max(alpha, rough * 0.3 * smoothstep(0.0, 0.05, vDepth));
  // A thin broken line of foam where the water laps the stones.
  float lap = smoothstep(0.0, 0.008, vDepth) * (1.0 - smoothstep(0.02, 0.06, vDepth));
  // Sampled only along the edge, with gradients taken outside the branch.
  vec2 px = dFdx(p), py = dFdy(p);
  if (lap > 0.0 && sheet < 1.0) {
    vec2 s1 = vec2(1.7, 3.1), s2 = vec2(2.9, 2.3);
    float f1 = textureGrad(ripples, p * s1 - vec2(time * 0.09, 0.0), px * s1, py * s1).x;
    float f2 = textureGrad(ripples, p * s2 - vec2(time * 0.05, time * 0.03), px * s2, py * s2).y;
    float broken = smoothstep(0.3, 0.5, f1 * f2);
    float foam = lap * broken * (1.0 - sheet);
    color = mix(color, vec3(0.9, 0.92, 0.9) * light, foam * 0.7);
    alpha = max(alpha, foam * 0.6);
  }
  alpha = mix(alpha, 0.95 * smoothstep(0.0, 0.03, vDepth), sheet);
  gl_FragColor = vec4(color, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}
`;

// White water where the current breaks around a rock: a ring hugging the stone and a
// V of foam trailing downstream, broken up by the ripple texture as it drifts away.
const foamVertexShader = /* glsl */ `
attribute vec2 local;
varying vec2 vLocal;
varying vec3 vWorld;
#include <fog_pars_vertex>
void main() {
  vLocal = local;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vec4 mvPosition = viewMatrix * world;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}
`;

const foamFragmentShader = /* glsl */ `
uniform sampler2D ripples;
uniform float time;
uniform float ice;
uniform float light;
uniform float strength;
// Position in rock radii from its centre, x downstream.
varying vec2 vLocal;
varying vec3 vWorld;
#include <common>
#include <fog_pars_fragment>
void main() {
  vec2 l = vLocal;
  float r = length(l);
  // A pillow of white water on the stone's upstream side and around it.
  float ring = exp(-pow((r - 0.95) / 0.32, 2.0)) * (0.7 + 0.3 * smoothstep(0.5, -0.8, l.x));
  // A broken trail downstream that widens and thins out.
  float down = max(l.x, 0.0);
  float trail = exp(-pow(l.y / (0.75 + down * 0.22), 2.0)) * smoothstep(0.4, 1.3, l.x);
  float f = max(ring, trail * exp(-down / 2.6));
  vec2 p = vWorld.xz;
  float n1 = texture2D(ripples, p * vec2(1.3, 2.4) - vec2(time * 0.7, 0.0)).x;
  float n2 = texture2D(ripples, p * vec2(3.1, 3.7) - vec2(time * 1.1, time * 0.05)).y;
  float foam = smoothstep(0.3, 0.65, f * (0.35 + 0.65 * n1) + 0.3 * f * n2);
  float alpha = foam * 0.85 * (1.0 - ice) * clamp(strength * 2.2, 0.6, 1.3);
  gl_FragColor = vec4(vec3(0.92, 0.95, 0.94) * light, min(alpha, 1.0));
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
  panorama: { value: THREE.Texture | null };
  reflectWoodland: { value: boolean };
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
    panorama: { value: null },
    reflectWoodland: { value: false },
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
  // The foam shares the water's ripples, clock, light and ice.
  const foam = new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    vertexShader: foamVertexShader,
    fragmentShader: foamFragmentShader,
    transparent: true,
    depthWrite: false,
    fog: true,
  });
  Object.assign(foam.uniforms, {
    ripples: uniforms.ripples,
    time: uniforms.time,
    ice: uniforms.ice,
    light: uniforms.light,
    strength: uniforms.strength,
  });
  return { material, foam, uniforms };
}
