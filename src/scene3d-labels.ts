import * as THREE from "three";
import { siteProgress } from "./site-progress";
import { COLS, type Homestead, LAND_ROWS, type Labour, openSite, wooded } from "./world";

// Text over the 3D view: map labels, site progress and labour gains, as HTML elements pinned
// to points in the world. Each rendered frame moves them to where those points now appear,
// and hides any behind the camera or off the picture. Their words come from data attributes
// drawn by CSS, so they never join the page's text or accessible names; the tile buttons,
// Field Notes and the status message already say the same.

const floatMs = 1600;
const maxFloats = 6;
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const minus = "−";

/** What a job made and the daylight it cost, such as "+4 logs" and "−12 min". Walks show nothing. */
function floatLines(labour: Labour) {
  if (labour.kind === "walk") return [];
  const lines = labour.gains.map(
    ([material, n]) => `+${n} ${material === "logs" && n === 1 ? "log" : material}`,
  );
  if (labour.minutes > 0) lines.push(`${minus}${labour.minutes} min`);
  return lines;
}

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
  function label(className: string, text: string) {
    const element = document.createElement("div");
    element.className = className;
    element.dataset.text = text;
    return element;
  }

  // Site names sit on the ground at the north edge of each site. A cabin raised on a site
  // stands over its name, so the name hides behind it.
  const sites = [
    { element: label("map-label site", "WOODED SITE"), x: wooded.x + 1.7, z: wooded.y - 0.15 },
    { element: label("map-label site", "OPEN SITE"), x: openSite.x + 1.5, z: openSite.y - 0.15 },
  ];
  for (const { element, x, z } of sites) pin(element, x, 0, z);
  const covered = new Set<HTMLElement>();
  pin(label("map-label site", "RIVER TO TOWN →"), 14, 0, 8.65);
  for (let x = 0; x < COLS; x++)
    pin(label("map-label coordinate", String.fromCharCode(65 + x)), x + 0.5, 0, LAND_ROWS + 0.16);
  for (let z = 0; z < LAND_ROWS; z++)
    pin(label("map-label coordinate", String(z + 1)), -0.18, 0, z + 0.52);

  /** Hide site names under a cabin, and show each unfinished site's progress over it. */
  function sync(game: Homestead) {
    for (const { element, x, z } of sites) {
      const tile = { x: Math.floor(x), y: Math.floor(z + 0.3) };
      const under = game.cabins.some((cabin) => cabin.stage && cabin.contains(tile));
      if (under === covered.has(element)) continue;
      if (under) covered.add(element);
      else covered.delete(element);
      dirty = true;
    }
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

  /** Float a job's gains and cost up from the tile where it happened. */
  function float(labour: Labour) {
    const lines = floatLines(labour);
    if (!lines.length) return;
    const box = document.createElement("div");
    box.className = reducedMotion() ? "labour-float" : "labour-float rising";
    for (const text of lines) {
      const line = document.createElement("span");
      line.dataset.text = text;
      box.append(line);
    }
    const floats = layer.querySelectorAll<HTMLElement>(".labour-float");
    if (floats.length >= maxFloats) unpin(floats[0]);
    pin(box, labour.tile.x + 0.5, 0.95, labour.tile.y + 0.5);
    window.setTimeout(() => unpin(box), floatMs);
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
      const off =
        covered.has(element) ||
        projected.z > 1 ||
        Math.abs(projected.x) > 1.15 ||
        Math.abs(projected.y) > 1.15;
      element.style.display = off ? "none" : "";
      if (off) continue;
      element.style.left = `${(((projected.x + 1) / 2) * width).toFixed(1)}px`;
      element.style.top = `${(((1 - projected.y) / 2) * height).toFixed(1)}px`;
    }
  }

  return { sync, float, place };
}
