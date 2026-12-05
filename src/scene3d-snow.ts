// Continuous value noise in world coordinates. A fixed field keeps the same
// sheltered patches from one morning to the next and after a save reload.
export const snowNoise = /* glsl */ `
float snowHash(vec2 p) {
  vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float snowDrift(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(snowHash(i), snowHash(i + vec2(1, 0)), f.x),
             mix(snowHash(i + vec2(0, 1)), snowHash(i + vec2(1)), f.x), f.y);
}
`;
