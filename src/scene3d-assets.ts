import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

/** A self-contained static model. One unit is one tile, +Y is up, +Z is south.
 * Clone the returned template for additional placements. All clones share GPU resources. */
export async function loadModel(url: string): Promise<THREE.Group> {
  const { scene } = await new GLTFLoader().loadAsync(url);
  let found = false;
  scene.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.castShadow = node.receiveShadow = true;
      found = true;
    }
  });
  if (!found) throw Error(`No mesh in ${url}`);
  return scene;
}

/** Call once on the template after retiring all its instances, never per clone. */
export function disposeModel(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  const bitmaps = new Set<ImageBitmap>();
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    geometries.add(node.geometry);
    for (const material of [node.material].flat()) materials.add(material);
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) {
    for (const value of Object.values(material))
      if (value instanceof THREE.Texture) textures.add(value);
    material.dispose();
  }
  for (const texture of textures) {
    if (typeof ImageBitmap !== "undefined" && texture.image instanceof ImageBitmap)
      bitmaps.add(texture.image);
    texture.dispose();
  }
  for (const bitmap of bitmaps) bitmap.close();
}

/** Keep the procedural scene usable while loading or if a request fails.
 * A page restored from the back/forward cache still owns its instances. */
export function usePageModel(url: string, ready: (model: THREE.Group) => void, failed: () => void) {
  let retired = false;
  let template: THREE.Group | undefined;
  window.addEventListener("pagehide", (event) => {
    if (event.persisted) return;
    retired = true;
    if (template) disposeModel(template);
  });
  void loadModel(url).then(
    (model) => {
      if (retired) return disposeModel(model);
      template = model;
      ready(model);
    },
    (error) => {
      if (retired) return;
      console.warn(`Keeping the original model because ${url} could not load`, error);
      failed();
    },
  );
}
