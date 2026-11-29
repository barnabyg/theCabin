/** The Zoom in, Zoom out and Reset view buttons beside the map. */
export function cameraButtons(
  viewport: HTMLElement,
  actions: { zoomIn: () => void; zoomOut: () => void; reset: () => void },
) {
  const controls = document.createElement("div");
  controls.className = "camera-controls";
  const control = (label: string, text: string, click: () => void) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "map-tool";
    b.textContent = text;
    b.title = label;
    b.setAttribute("aria-label", label);
    b.onclick = click;
    controls.append(b);
    return b;
  };
  const zoomIn = control("Zoom in", "+", actions.zoomIn);
  const zoomOut = control("Zoom out", "−", actions.zoomOut);
  control("Reset view", "⌖", actions.reset);
  viewport.after(controls);
  return { zoomIn, zoomOut };
}
