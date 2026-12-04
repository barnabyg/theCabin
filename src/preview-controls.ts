import type { CameraRig, Framing } from "./scene3d-rig";
import { detailedPreview } from "./art-preview";

// Match framing in both scenes, including the height of each inspection target.
const views: Record<string, Framing> = {
  Clearing: { x: 8.5, y: 0.43, z: 5, yaw: 0.24, pitch: 0.58, distance: 6.3 },
  Cabin: { x: 8.5, y: 0.85, z: 4, yaw: 0.32, pitch: 0.47, distance: 4.7 },
  Settler: { x: 8.5, y: 0.35, z: 5.57, yaw: 0.32, pitch: 0.2, distance: 1.14 },
  Fur: { x: 8.22, y: 0.29, z: 6.23, yaw: 0.16, pitch: 0.42, distance: 1.05 },
  Logs: { x: 9.5, y: 0.14, z: 5.5, yaw: 0.65, pitch: 0.69, distance: 1.35 },
  Woodland: { x: 5.55, y: 0, z: 3.3, yaw: 0.32, pitch: 0.64, distance: 6.9 },
  Bank: { x: 6.4, y: 0, z: 8.1, yaw: 0.3, pitch: 0.7, distance: 4.2 },
  Overview: { x: 8, y: 0, z: 4, yaw: 0, pitch: 0.72, distance: 17 },
};

export function previewControls(terrain: HTMLElement, rig: CameraRig, moved: () => void) {
  const url = new URL(location.href);
  const bar = document.createElement("div");
  bar.className = "preview-controls";
  const select = document.createElement("select");
  select.setAttribute("aria-label", "Preview viewpoint");
  for (const key of Object.keys(views)) select.add(new Option(key, key));
  const requested = url.searchParams.get("shot");
  if (requested && Object.hasOwn(views, requested)) select.value = requested;
  const compare = document.createElement("a");
  compare.textContent = detailedPreview ? "View original" : "View prototype";
  const sunrise = document.createElement("a"),
    noon = document.createElement("a");
  sunrise.textContent = "Sunrise";
  noon.textContent = "Noon";
  const time = document.createElement("a");
  const dusk = url.searchParams.get("time") === "dusk";
  time.textContent = dusk ? "Daylight" : "Dusk";
  const labels = document.createElement("button");
  labels.textContent = "Map labels";
  const toggle = (show: boolean) => {
    terrain.classList.toggle("preview-hide-labels", !show);
    labels.setAttribute("aria-pressed", String(show));
  };
  labels.onclick = () => toggle(labels.getAttribute("aria-pressed") !== "true");
  const show = () => {
    Object.assign(rig.goal, views[select.value]);
    rig.settle();
    moved();
    toggle(select.value === "Overview");
    url.searchParams.set("shot", select.value);
    const other = new URL(url);
    other.searchParams.set("prototype", detailedPreview ? "original" : "art");
    compare.href = other.href;
    const lighting = new URL(url);
    lighting.searchParams.set("time", dusk ? "day" : "dusk");
    time.href = lighting.href;
    lighting.searchParams.set("time", "sunrise");
    sunrise.href = lighting.href;
    lighting.searchParams.set("time", "noon");
    noon.href = lighting.href;
  };
  select.onchange = show;
  bar.append(
    detailedPreview ? "Art preview " : "Original models ",
    select,
    compare,
    sunrise,
    noon,
    time,
    labels,
  );
  document.querySelector(".topbar .location")?.replaceWith(bar);
  show();
}
