import * as THREE from "three";

// One travelling gust crosses both canopy and ground cover. Local height pins
// roots, while world coordinates keep neighbouring instances in phase.
const time = { value: -1 };
const impact = { value: new THREE.Vector3(0, 0, -10) };

export function windTime(now: number, still: boolean) {
  time.value = still ? -1 : now / 1000;
  if (still) impact.value.z = -10;
}

/**
 * The travelling gust the shader bends plants with, at ground point x, z and `seconds` on the
 * page clock, from 0 (lull) to 1 (strongest gust). The wind sound follows it.
 */
export function gust(seconds: number, x: number, z: number) {
  const phase = seconds * 1.8 - (x * 0.85 + z * 0.32);
  const strength = 0.45 + 0.42 * Math.sin(phase) + 0.22 * Math.sin(phase * 1.73 + seconds);
  // The shader's gust runs from about -0.19 to 1.09.
  return Math.min(1, Math.max(0, (strength + 0.19) / 1.28));
}

export function disturb(x: number, z: number, when: number) {
  impact.value.set(x, z, when / 1000);
}

export function wind(material: THREE.Material, grass = false) {
  const before = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => `${key}-wind-${grass}`;
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    shader.uniforms.breezeTime = time;
    shader.uniforms.treeImpact = impact;
    shader.vertexShader =
      `uniform float breezeTime;
uniform vec3 treeImpact;
` +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
#include <begin_vertex>
if (breezeTime >= 0.) {
  vec4 localPlant = vec4(position, 1.);
  #ifdef USE_INSTANCING
    localPlant = instanceMatrix * localPlant;
  #endif
  vec2 patchPos = (modelMatrix * localPlant).xz;
  float phase = breezeTime * 1.8 - dot(patchPos, vec2(.85,.32));
  float gust = .45 + .42*sin(phase) + .22*sin(phase*1.73 + breezeTime);
  float radius = distance(patchPos, treeImpact.xy);
  float age = breezeTime - treeImpact.z - radius*.08;
  if (age > 0. && age < 1.)
    gust += 4.*sin(age*15.)*exp(-5.*age)*max(0.,1.-radius/2.);
  float bend = ${grass ? "max(position.y,0.) * .12" : "pow(max(position.y-.18,0.),1.5) * .023"};
  transformed.xz += vec2(1.,.32)*bend*gust;
}
`,
      );
  };
}
