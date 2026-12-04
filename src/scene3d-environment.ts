import * as THREE from "three";

// A small linear-light panorama shared by rough surface reflections and the
// river. The bright opening faces local +X. Rotate it with the sun instead of
// capturing and filtering six new views of the clearing every frame.
export function clearingEnvironment() {
  const width = 256,
    height = 128;
  const data = new Uint8Array(width * height * 4);
  const sky = new THREE.Color(0xb8d1e6),
    earth = new THREE.Color(0x766547),
    trees = new THREE.Color(0x354733),
    opening = new THREE.Color(0xffe6be),
    pixel = new THREE.Color();
  for (let y = 0; y < height; y++) {
    const elevation = Math.PI * ((y + 0.5) / height - 0.5);
    const h = Math.sin(elevation);
    for (let x = 0; x < width; x++) {
      const angle = 2 * Math.PI * ((x + 0.5) / width - 0.5);
      const ridge =
        0.16 +
        0.06 * Math.sin(7 * angle) +
        0.024 * Math.cos(19 * angle) +
        0.012 * Math.sin(43 * angle);
      pixel
        .copy(earth)
        .lerp(trees, THREE.MathUtils.smoothstep(h, -0.22, 0))
        .lerp(sky, THREE.MathUtils.smoothstep(h, ridge - 0.04, ridge + 0.09));
      const alignment = Math.cos(angle) * Math.cos(elevation) * 0.8 + h * 0.6;
      pixel.lerp(opening, Math.max(0, alignment) ** 12);
      const i = 4 * (y * width + x);
      data[i] = Math.round(pixel.r * 255);
      data[i + 1] = Math.round(pixel.g * 255);
      data[i + 2] = Math.round(pixel.b * 255);
      data[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, width, height);
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.wrapS = THREE.RepeatWrapping;
  texture.magFilter = texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
