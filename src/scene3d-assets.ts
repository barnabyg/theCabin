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
export async function usePageModel(url: string, ready: (model: THREE.Group) => void) {
  let retired = false;
  let template: THREE.Group | undefined;
  function retire(event: PageTransitionEvent) {
    if (event.persisted) return;
    retired = true;
    if (template) disposeModel(template);
  }
  window.addEventListener("pagehide", retire);
  try {
    template = await loadModel(url);
  } catch (error) {
    window.removeEventListener("pagehide", retire);
    throw error;
  }
  if (retired) disposeModel(template);
  else ready(template);
}

/** Load independently. A retry must never install a second copy of a successful asset. */
export function loadArtwork(tasks: Record<string, () => Promise<void>>) {
  const panel = document.createElement("div");
  panel.className = "art-loading";
  const message = document.createElement("span");
  message.setAttribute("role", "status");
  const retry = document.createElement("button");
  retry.type = "button";
  retry.textContent = "Retry artwork";
  panel.append(message, retry);
  document.querySelector(".topbar")?.append(panel);
  const pending = new Set<string>();
  const failed = new Set<string>();
  function show() {
    const parts = [];
    if (pending.size) parts.push(`Loading ${[...pending].join(", ")}…`);
    if (failed.size) parts.push(`Using simpler artwork for ${[...failed].join(", ")}.`);
    message.textContent = parts.join(" ");
    retry.hidden = !failed.size;
    panel.hidden = !parts.length;
  }
  async function run(name: string) {
    failed.delete(name);
    pending.add(name);
    show();
    try {
      await tasks[name]();
    } catch (error) {
      failed.add(name);
      console.warn(`Could not load ${name}`, error);
    } finally {
      pending.delete(name);
      show();
    }
  }
  retry.onclick = () => {
    for (const name of [...failed]) void run(name);
  };
  for (const name of Object.keys(tasks)) void run(name);
}
