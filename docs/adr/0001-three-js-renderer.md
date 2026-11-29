# 1. Draw the map with three.js

Date: 2026-11-29

## Status

Accepted. Since #78 the 3D view is the only map view; the canvas renderer is gone.

## Context

The map is a painted backdrop with sprites and `Mesh` models projected from one fixed camera (`map-camera.ts`) and painted back to front on a 2D canvas (`landscape.ts`). The view cannot rotate or tilt, the backdrop's scale never matches the settler and trees, and hit testing relies on clipped tile buttons and canvas paths. Games in the genre offer a free camera. A throwaway prototype (`prototype/3d-camera`) showed that the game's own low-poly models read well in WebGL with an RTS camera.

## Decision

- Render the map with three.js, pinned to an exact version (0.187.0, with `@types/three` 0.187.0), bundled by esbuild into `main.js`.
- Build scene geometry from the existing `Mesh` models. `Mesh.raw` records each face's world-space vertices and base colour, so one model source serves both renderers during the migration.
- Rebuild an object's geometry only when its plot or cabin changes, keyed by a short description of what it shows, and dispose the geometry it replaces. Render on demand, not every frame.
- Keep the native tile buttons as the keyboard, screen-reader and test path. In the 3D view they are visually hidden and take no pointer input; a pointer click raycasts to a tile and clicks its button, so both paths share the game's tile handler.
- Develop behind `?view=3d`, with the canvas view as the default, until the last ticket of #71 deletes the canvas renderer.

## Consequences

- `main.js` grows from 87 kB to about 640 kB minified (34 kB to about 177 kB gzipped), for every scenario, because three.js is bundled statically.
- WebGL is required for the 3D view. Headless Chromium provides it through software rendering, so Playwright covers the 3D view, but tests assert DOM and scene state rather than pixels.
- Two renderers coexisted until #78, which deleted the canvas painter, its projection, the painted backdrop and sprite art. `Mesh` now only collects faces for `geometryOf`, and the building cards draw their pictures with the same renderer into an off-screen target.
- With the canvas gone, `main.js` is about 673 kB minified (190 kB gzipped), and about 2 MB of WebP art no longer ships.
- Every Playwright test now runs in the 3D view on software WebGL, so the suite is slower than it was with the canvas view. Tests reach the hidden tile buttons by keyboard and the pointer through `window.__cabin3d.screenOf`.
- Upgrading three.js is a deliberate change: bump both pins together and check the release notes for breaking changes.
- The map area no longer keeps the painted backdrop's 16:9 shape: the scene fills whatever space the window leaves, and on boards narrower than 16:9 the camera widens its vertical field of view so the clearing's full width stays in view. Modules named after the canvas era were renamed: `map-mesh.ts` to `mesh.ts`, `map-models.ts` to `cabin-layout.ts` and `camera-controls.ts` to `camera-buttons.ts`.
