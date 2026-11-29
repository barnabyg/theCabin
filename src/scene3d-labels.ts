import * as THREE from "three";
import { siteProgress } from "./site-progress";
import type { Homestead } from "./world";

// Text over the 3D view, such as site progress, as HTML elements pinned
// to points in the world. Each rendered frame moves them to where those points now appear,
// and hides any behind the camera or off the picture. Their words come from data attributes
// drawn by CSS, so they never join the page's text or accessible names; Field Notes and the
// cabin guide already say the same.

export function startLabels(terrain: HTMLElement) {
  const layer = document.createElement("div");
  layer.className = "scene-labels";
  layer.setAttribute("aria-hidden", "true");
  terrain.append(layer);
  const pins = new Map<HTMLElement, THREE.Vector3>();
  let dirty = true;

  function pin(element: HTMLElement, x: number, height: number, z: number) {
    const at = pins.get(element);
    if (at) {
      if (at.x === x && at.y === height && at.z === z) return;
      at.set(x, height, z);
    } else {
      pins.set(element, new THREE.Vector3(x, height, z));
      layer.append(element);
    }
    dirty = true;
  }
  function unpin(element: HTMLElement) {
    pins.delete(element);
    element.remove();
  }
  /** Show each unfinished site's progress over it, as the canvas view does. */
  function sync(game: Homestead) {
    const wanted = siteProgress(game);
    for (const element of layer.querySelectorAll<HTMLElement>(".site-progress"))
      if (!wanted.has(element.dataset.site ?? "")) unpin(element);
    for (const [site, { at, text, share }] of wanted) {
      let element = layer.querySelector<HTMLElement>(`.site-progress[data-site="${site}"]`);
      if (!element) {
        element = document.createElement("div");
        element.className = "site-progress";
        element.dataset.site = site;
      }
      pin(element, at[0], at[1], at[2]);
      element.style.setProperty("--share", share.toFixed(3));
      element.dataset.text = text;
      element.classList.toggle("ready", share >= 1);
    }
  }

  const projected = new THREE.Vector3();
  const seen = new THREE.Matrix4();
  let lastView = "";
  /** Move every label to where its point appears through the camera. */
  function place(camera: THREE.Camera, width: number, height: number) {
    seen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const key = `${seen.elements.join()},${width},${height}`;
    if (!dirty && key === lastView) return;
    dirty = false;
    lastView = key;
    for (const [element, at] of pins) {
      projected.copy(at).applyMatrix4(seen);
      // Points behind the camera project beyond the far plane.
      const off = projected.z > 1 || Math.abs(projected.x) > 1.15 || Math.abs(projected.y) > 1.15;
      element.style.display = off ? "none" : "";
      if (off) continue;
      element.style.left = `${(((projected.x + 1) / 2) * width).toFixed(1)}px`;
      element.style.top = `${(((1 - projected.y) / 2) * height).toFixed(1)}px`;
    }
  }

  return { sync, place };
}
