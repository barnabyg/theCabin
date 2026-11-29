# 1. Draw the map with three.js

Date: 2026-11-29

## Status

Accepted. The 3D view is opt-in with `?view=3d` until it replaces the canvas map (#71).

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
- Two renderers coexist until #78. Model changes land in `map-models.ts` once and show in both views; view-only features (placement ghost, effects, labels, seasons) are ported ticket by ticket.
- Upgrading three.js is a deliberate change: bump both pins together and check the release notes for breaking changes.
