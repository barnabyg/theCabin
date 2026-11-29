import { camera, project, view, zoomLimits } from "./map-camera";
import type { Point } from "./world";

const defaultZoom = 1.6;
// The vertical centre of the buildable rows and their pines, in view units.
const fieldCentre = 365;
const zoomStep = 1.25;
const dragThreshold = 4;

/** The Zoom in, Zoom out and Reset view buttons beside the map, shared by both map views. */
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

// The tile plane is a scrollable layer sized to the zoomed map. Native scrolling
// pans it, so focused or scripted tiles scroll into view on their own. The
// canvas behind it stays the size of the board and paints the visible part.
// Panels floating over the board's east edge add as much panning room, so every
// tile can be brought out from under them.
export function startCamera(
  viewport: HTMLElement,
  plane: HTMLElement,
  panels: HTMLElement,
  settler: () => Point,
  onChange: () => void,
) {
  let frame: number | undefined;
  let applying = false;
  const room = document.createElement("div");
  room.setAttribute("aria-hidden", "true");
  Object.assign(room.style, { position: "absolute", top: "0", width: "1px", height: "1px" });
  viewport.append(room);

  // Pixels of the board's east edge hidden behind the floating panels.
  function covered() {
    const board = viewport.getBoundingClientRect(),
      over = panels.getBoundingClientRect();
    if (!over.width || over.top >= board.bottom || over.bottom <= board.top) return 0;
    return Math.min(board.width, Math.max(0, board.right - over.left));
  }
  // The covered strip in view units at the current zoom.
  function hidden(px: number) {
    return viewport.clientWidth ? (px / viewport.clientWidth) * (view.width / camera.zoom) : 0;
  }

  function sync() {
    if (applying) return;
    const width = plane.offsetWidth,
      height = plane.offsetHeight;
    if (!width || !height) return;
    camera.left = (viewport.scrollLeft / width) * view.width;
    camera.top = (viewport.scrollTop / height) * view.height;
  }
  function requestPaint() {
    if (frame !== undefined) return;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      onChange();
    });
  }
  function clamp(value: number, visible: number, total: number) {
    return Math.min(Math.max(0, value), total - visible);
  }
  function place(zoom: number, left: number, top: number) {
    camera.zoom = Math.min(zoomLimits.max, Math.max(zoomLimits.min, zoom));
    const px = covered();
    camera.left = clamp(left, view.width / camera.zoom, view.width + hidden(px));
    camera.top = clamp(top, view.height / camera.zoom, view.height);
    applying = true;
    plane.style.width = plane.style.height = `${camera.zoom * 100}%`;
    room.style.left = `${plane.offsetWidth + px - 1}px`;
    viewport.style.scrollPaddingRight = `${px}px`;
    viewport.scrollLeft = (camera.left / view.width) * plane.offsetWidth;
    viewport.scrollTop = (camera.top / view.height) * plane.offsetHeight;
    applying = false;
    zoomOut.disabled = camera.zoom <= zoomLimits.min;
    zoomIn.disabled = camera.zoom >= zoomLimits.max;
    onChange();
  }
  // Zoom about a fraction of the board so the ground there stays put.
  function zoomAt(zoom: number, fx = 0.5, fy = 0.5) {
    sync();
    const x = camera.left + (fx * view.width) / camera.zoom,
      y = camera.top + (fy * view.height) / camera.zoom;
    const next = Math.min(zoomLimits.max, Math.max(zoomLimits.min, zoom));
    // The widest zoom always frames the whole painting.
    if (next <= zoomLimits.min) place(next, 0, 0);
    else place(next, x - (fx * view.width) / next, y - (fy * view.height) / next);
  }
  function reset() {
    const p = settler();
    const x = project([p.x + 0.5, 0, p.y + 0.5]).x;
    camera.zoom = defaultZoom;
    const clear = view.width / defaultZoom - hidden(covered());
    place(defaultZoom, x - clear / 2, fieldCentre - view.height / (2 * defaultZoom));
  }
  // Pan the least distance that keeps a ground point inside the middle of the view.
  function reveal(p: Point) {
    sync();
    // The whole-painting view holds still. Collapse the panels to see under them.
    if (camera.zoom <= zoomLimits.min) return;
    const { x, y } = project([p.x + 0.5, 0, p.y + 0.5]);
    const width = view.width / camera.zoom - hidden(covered()),
      height = view.height / camera.zoom;
    const marginX = width * 0.18,
      marginY = height * 0.18;
    const left = Math.min(Math.max(camera.left, x + marginX - width), x - marginX);
    const top = Math.min(Math.max(camera.top, y + marginY - height), y - marginY);
    if (left !== camera.left || top !== camera.top) place(camera.zoom, left, top);
  }

  const { zoomIn, zoomOut } = cameraButtons(viewport, {
    zoomIn: () => zoomAt(camera.zoom * zoomStep),
    zoomOut: () => zoomAt(camera.zoom / zoomStep),
    reset,
  });

  viewport.addEventListener("scroll", () => {
    sync();
    requestPaint();
  });
  viewport.addEventListener(
    "wheel",
    (event) => {
      if (event.ctrlKey && Math.abs(event.deltaY) < 1) return;
      event.preventDefault();
      const bounds = viewport.getBoundingClientRect();
      const delta = event.deltaMode === 1 ? event.deltaY * 33 : event.deltaY;
      zoomAt(
        camera.zoom * Math.exp(-delta * 0.0015),
        (event.clientX - bounds.left) / bounds.width,
        (event.clientY - bounds.top) / bounds.height,
      );
    },
    { passive: false },
  );

  let drag: { id: number; x: number; y: number; left: number; top: number } | undefined;
  let dragging = false;
  viewport.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "touch" || event.button !== 0) return;
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: viewport.scrollLeft,
      top: viewport.scrollTop,
    };
    dragging = false;
  });
  viewport.addEventListener("pointermove", (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const dx = event.clientX - drag.x,
      dy = event.clientY - drag.y;
    if (!dragging && Math.hypot(dx, dy) < dragThreshold) return;
    if (!dragging) {
      dragging = true;
      // Capture only once a drag starts, so plain clicks keep their tile target.
      viewport.setPointerCapture(event.pointerId);
      viewport.classList.add("dragging");
    }
    viewport.scrollLeft = drag.left - dx;
    viewport.scrollTop = drag.top - dy;
  });
  const endDrag = (event: PointerEvent) => {
    if (!drag || event.pointerId !== drag.id) return;
    drag = undefined;
    viewport.classList.remove("dragging");
    if (!dragging) return;
    // Swallow the click that ends a drag so it neither selects nor places.
    const swallow = (click: MouseEvent) => {
      click.stopPropagation();
      click.preventDefault();
    };
    window.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", swallow, { capture: true }));
    dragging = false;
  };
  viewport.addEventListener("pointerup", endDrag);
  viewport.addEventListener("pointercancel", endDrag);

  window.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const target = event.target;
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
    if (event.key === "+" || event.key === "=") zoomAt(camera.zoom * zoomStep);
    else if (event.key === "-" || event.key === "_") zoomAt(camera.zoom / zoomStep);
    else if (event.key === "0") reset();
    else return;
    event.preventDefault();
  });
  // Keep the same ground in view when the board changes size.
  const refit = new ResizeObserver(() => place(camera.zoom, camera.left, camera.top));
  refit.observe(viewport);
  refit.observe(panels);
  return { sync, reveal, reset };
}
