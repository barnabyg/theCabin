import * as THREE from "three";
import atlasUrl from "./art/homestead.jpg";
import logUrl from "./art/log.glb";
import { detailedPreview, preview } from "./art-preview";
import { pileLabel } from "./cabin-layout";
import { cameraButtons } from "./camera-buttons";
import { currentLight } from "./daylight";
import { graphicsControl, presets } from "./graphics";
import { plotTiles } from "./map-grid";
import { previewCabin } from "./preview-cabin";
import { previewControls } from "./preview-controls";
import { previewTrapline } from "./preview-trapline";
import { loadArtwork, usePageModel } from "./scene3d-assets";
import { modelMaterial } from "./scene3d-common";
import { DistanceDetail } from "./scene3d-distance";
import { startEffects3d } from "./scene3d-effects";
import { traplineRack } from "./scene3d-fur";
import { finishedModel, startGhost } from "./scene3d-ghost";
import { startLabels } from "./scene3d-labels";
import { startLight } from "./scene3d-light";
import { plainLook, type SceneLook, sameLook } from "./scene3d-look";
import type { TreeDetail } from "./scene3d-models";
import { CameraRig, type Framing } from "./scene3d-rig";
import { startRiver } from "./scene3d-river";
import { buildTerrain } from "./scene3d-terrain";
import { timberModels } from "./scene3d-timber";
import { startWeather } from "./scene3d-weather";
import { undergrowth, woodland } from "./scene3d-woodland";
import { startWorld3d } from "./scene3d-world";
import { coordinate, type Homestead, land, type Point } from "./world";

// The map view. It draws the game in WebGL and turns pointer input into tile choices.
// The tile buttons stay in the DOM, visually hidden, as the keyboard and screen-reader path.

export interface Scene3dInput {
  /** The pointer is over this tile (or no tile) at the given client position. */
  hover(tile: Point | undefined, clientX: number, clientY: number): void;
  leave(): void;
  /** A click without a drag chose this tile. */
  select(tile: Point): void;
  /** A right-click without a drag sent the settler to this tile. */
  move(tile: Point): void;
  /** Keys the game has already claimed, such as R to rotate a plan. */
  claimed(event: KeyboardEvent): boolean;
  /** Named places with nothing built on them, such as the town road, labelled on the map. */
  places?: { text: string; tile: Point; furReady?: () => boolean }[];
}

const dragThreshold = 5;
const zoomStep = 1.25;
const panKeys = new Set(["w", "a", "s", "d", "q", "e", "r", "f"]);
const tilesByName = new Map(plotTiles.map((p) => [coordinate(p).toUpperCase(), p]));

/** True when WebGL runs on the CPU, as in headless test browsers or machines without a GPU. */
function softwareRendering() {
  const gl = document.createElement("canvas").getContext("webgl2");
  if (!gl) return true;
  const info = gl.getExtension("WEBGL_debug_renderer_info");
  const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  gl.getExtension("WEBGL_lose_context")?.loseContext();
  return /swiftshader|llvmpipe|software/i.test(name);
}

export function startScene3d(
  game: Homestead,
  terrain: HTMLElement,
  panels: HTMLElement,
  input: Scene3dInput,
) {
  const canvas = document.createElement("canvas");
  canvas.className = "scene-3d";
  canvas.setAttribute("aria-hidden", "true");
  // Without a GPU, antialiasing and the shadow pass make each frame take seconds.
  const software = softwareRendering();
  // Matched review views keep resolution, multisampling and scene detail fixed
  // while switching the directional shadow pass on or off.
  const lighting = new URLSearchParams(location.search).get("lighting");
  const review = lighting === "full" || lighting === "contact";
  const multisample = !software || review;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: multisample });
  terrain.append(canvas);
  // Software WebGL is bound by pixels filled, so it draws at half resolution and scales up.

  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 400);
  const wide = 16 / 9;
  const halfWidth = Math.atan(Math.tan(THREE.MathUtils.degToRad(45) / 2) * wide);
  const rig = new CameraRig(camera);
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
  // Software WebGL also gets a lighter forest, ground shader and fewer grass tufts.
  const detail = new DistanceDetail();
  const terrain3d = buildTerrain(scene, anisotropy, plainLook, software ? "low" : "full", detail);
  const light = startLight(scene, plainLook);
  // The sun's shadow camera is fixed in world space. Orbiting the sample
  // can reuse the same map until the light or a shadow caster changes.
  if (preview) light.sun.shadow.autoUpdate = false;
  function shadowsChanged() {
    light.sun.shadow.needsUpdate = true;
    invalidate();
  }
  const river = startRiver(scene, anisotropy, plainLook, { invalidate, software, light });
  const trees: TreeDetail = software ? "low" : "full";
  const atlas = detailedPreview ? new THREE.Texture() : undefined;
  if (atlas) {
    // A neutral timber surface keeps the cabin and rack visible during loading or failure.
    const fallback = document.createElement("canvas");
    fallback.width = fallback.height = 1;
    const brush = fallback.getContext("2d");
    if (brush) {
      brush.fillStyle = "#967452";
      brush.fillRect(0, 0, 1, 1);
    }
    atlas.image = fallback;
    atlas.needsUpdate = true;
    atlas.colorSpace = THREE.SRGBColorSpace;
    atlas.anisotropy = Math.min(4, anisotropy);
  }
  const exterior = atlas && previewCabin(atlas);
  const world = startWorld3d(scene, game, terrain3d.ground, detail, exterior, preview);
  const trap = input.places?.find((place) => place.furReady);
  const display = atlas
    ? previewTrapline(atlas)
    : trap && !preview
      ? traplineRack(trap.tile.x, trap.tile.y)
      : undefined;
  if (display && trap) {
    display.rack.traverse((object) => {
      object.userData.tile = trap.tile;
    });
    world.pickables.add(display.rack);
  }
  let logStatus = "procedural";
  async function loadWoodland() {
    const art = await woodland(anisotropy);
    terrain3d.ground.setWoodland(art.moss, art.gravel);
    river.setSurfaces(art.gravel, art.granite);
    if (detailedPreview) scene.add(undergrowth(art, detail));
    world.setTimber(timberModels(art, detail, detailedPreview), look);
    shadowsChanged();
  }
  if (!preview) loadArtwork({ woodland: loadWoodland });
  if (atlas) {
    loadArtwork({
      woodland: loadWoodland,
      homestead: async () => {
        const image = new Image();
        image.src = atlasUrl;
        await image.decode();
        atlas.dispose();
        atlas.image = image;
        atlas.needsUpdate = true;
        invalidate();
      },
      logs: async () => {
        logStatus = "loading";
        try {
          await usePageModel(logUrl, (model) => {
            world.setLogModel(model);
            logStatus = "loaded";
            shadowsChanged();
          });
        } catch (error) {
          logStatus = "fallback";
          throw error;
        }
      },
    });
  }
  const ghost = startGhost(scene, game);
  const labels = startLabels(terrain, input.places);
  // Smoke alone redraws slowly, and slower still without a GPU.
  const effects = startEffects3d(
    scene,
    game,
    world,
    labels,
    terrain,
    invalidate,
    software ? 250 : 80,
    trees,
  );
  const weather = startWeather(scene, software);

  // --- Rendering on demand ---------------------------------------------------------------
  let frame = 0;
  let last = 0;
  const held = new Set<string>();
  function invalidate() {
    if (!frame) frame = requestAnimationFrame(tick);
  }
  const axis = (plus: string, minus: string) => Number(held.has(plus)) - Number(held.has(minus));
  function applyHeld(dt: number) {
    if (!held.size) return false;
    const speed = rig.goal.distance * 0.9 * dt;
    const right = axis("d", "a"),
      forward = axis("w", "s");
    if (right || forward) rig.pan(right * speed, forward * speed);
    const yaw = axis("q", "e"),
      pitch = axis("r", "f");
    if (yaw || pitch) rig.turn(yaw * 1.6 * dt, pitch * 0.9 * dt);
    return true;
  }
  let drawn = 0;
  let castersMoved = false;
  function tick(now: number) {
    frame = 0;
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
    // The settler's walk and work poses keep to the clock even when frames are slow
    // (software WebGL), so they finish in real time rather than per frame.
    const elapsed = last ? Math.min(1, (now - last) / 1000) : 1 / 60;
    last = now;
    let moving = applyHeld(dt);
    if (rig.step(dt)) moving = true;
    const walking = world.animate(elapsed);
    if (river.animate(dt)) moving = true;
    const working = effects.animate();
    if (walking || working) moving = true;
    // Include the last frame when a pose settles or a falling tree disappears.
    if (castersMoved || walking || working) light.sun.shadow.needsUpdate = true;
    castersMoved = walking || working;
    if (weather.animate(dt)) moving = true;
    // Without a GPU each frame costs tens of milliseconds, so while things move draw at
    // most ten frames a second; the last frame of a movement is always drawn.
    if (!(software && moving && now - drawn < 100)) {
      if (detail.update(camera)) light.sun.shadow.needsUpdate = true;
      renderer.toneMappingExposure = light.atmosphere(rig.view.distance);
      renderer.render(scene, camera);
      labels.place(camera, canvas.clientWidth, canvas.clientHeight);
      drawn = now;
    }
    if (moving) frame = requestAnimationFrame(tick);
    else last = 0;
  }

  // Panels float over the board's east edge. Shift the picture so the camera's target
  // sits in the middle of the uncovered part.
  function resize() {
    const width = canvas.clientWidth,
      height = canvas.clientHeight;
    if (!width || !height) return;
    const board = canvas.getBoundingClientRect(),
      over = panels.getBoundingClientRect();
    const covered =
      over.width && over.top < board.bottom && over.bottom > board.top
        ? Math.min(width / 2, Math.max(0, board.right - over.left))
        : 0;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Keep at least the width a 45° view shows at 16:9, so a taller board shows more
    // ground above and below rather than cutting off the clearing's sides.
    camera.fov =
      camera.aspect >= wide
        ? 45
        : THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(halfWidth) / camera.aspect));
    camera.setViewOffset(width, height, covered / 2, 0, width, height);
    camera.updateProjectionMatrix();
    invalidate();
  }
  const limit = renderer.capabilities.maxTextureSize;
  graphicsControl(
    software || limit < 4096 || navigator.hardwareConcurrency <= 4 ? "Medium" : "High",
    (quality) => {
      const preset = presets[review ? "Ultra" : quality];
      const enhanced = review || quality !== "Medium";
      const canFilter =
        renderer.extensions.has("EXT_color_buffer_float") ||
        renderer.extensions.has("EXT_color_buffer_half_float");
      river.setEnvironment(light.setEnvironment(enhanced && canFilter));
      terrain3d.ground.setQuality(preset.surface, preset.density, enhanced);
      detail.range = preset.range;
      weather.setCount(preset.rain);
      renderer.setPixelRatio(multisample ? Math.min(window.devicePixelRatio, preset.pixels) : 0.5);
      const size = review ? 2048 : Math.min(preset.shadow, software ? 1024 : limit);
      renderer.shadowMap.enabled = review ? lighting === "full" : size > 0;
      const shadow = light.sun.shadow;
      shadow.map?.dispose();
      shadow.map = null;
      shadow.mapSize.setScalar(Math.max(1, size));
      resize();
      shadowsChanged();
    },
  );
  const resizer = new ResizeObserver(resize);
  resizer.observe(canvas);
  resizer.observe(panels);

  // --- Camera buttons and keys -----------------------------------------------------------
  const buttons = cameraButtons(terrain, {
    zoomIn: () => zoom(1 / zoomStep),
    zoomOut: () => zoom(zoomStep),
    reset,
  });
  function moved() {
    buttons.zoomIn.disabled = !rig.canZoomIn;
    buttons.zoomOut.disabled = !rig.canZoomOut;
    invalidate();
  }
  function zoom(factor: number, toward?: THREE.Vector3) {
    rig.zoom(factor, toward);
    moved();
  }
  function reset() {
    rig.reset();
    moved();
  }
  window.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.altKey || event.metaKey || input.claimed(event)) return;
    const target = event.target;
    if (
      target instanceof HTMLInputElement ||
      target instanceof HTMLTextAreaElement ||
      target instanceof HTMLSelectElement
    )
      return;
    const key = event.key.toLowerCase();
    if (panKeys.has(key)) {
      // A tap nudges the camera; holding the key keeps it moving.
      if (!event.repeat && !held.has(key)) {
        held.add(key);
        applyHeld(0.1);
      }
    } else if (key === "home" || key === "0") reset();
    else if (key === "+" || key === "=") zoom(1 / zoomStep);
    else if (key === "-" || key === "_") zoom(zoomStep);
    else return;
    event.preventDefault();
    moved();
  });
  window.addEventListener("keyup", (event) => {
    held.delete(event.key.toLowerCase());
  });
  window.addEventListener("blur", () => held.clear());

  // --- Picking ---------------------------------------------------------------------------
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hits: THREE.Intersection[] = [];
  const groundPoint = new THREE.Vector3();
  function aim(clientX: number, clientY: number) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(ndc, camera);
  }
  function groundAt(clientX: number, clientY: number, target = groundPoint) {
    aim(clientX, clientY);
    return raycaster.ray.intersectPlane(ground, target) ?? undefined;
  }
  function shown(object: THREE.Object3D | null) {
    for (; object; object = object.parent) if (!object.visible) return false;
    return true;
  }
  function visibleHit() {
    hits.length = 0;
    raycaster.intersectObject(world.pickables, true, hits);
    // The raycaster also hits hidden parts, such as the settler's stowed log and axe.
    return hits.find(({ object }) => shown(object));
  }
  // The object under the pointer selects its tile (a tree its own, the settler where it
  // stands, anything else the tile it covers). During placement only the ground counts.
  function tileAt(clientX: number, clientY: number): Point | undefined {
    aim(clientX, clientY);
    if (!game.planning) {
      const hit = visibleHit();
      if (hit) {
        if (hit.object.userData.settler) return { ...game.position };
        const own = hit.object.userData.tile as Point | undefined;
        if (own) return { ...own };
        const tile = { x: Math.floor(hit.point.x), y: Math.floor(hit.point.z) };
        if (land(tile)) return tile;
      }
    }
    const p = raycaster.ray.intersectPlane(ground, groundPoint);
    if (!p) return;
    const tile = { x: Math.floor(p.x), y: Math.floor(p.z) };
    return land(tile) ? tile : undefined;
  }

  // --- Pointer -----------------------------------------------------------------------------
  const anchor = new THREE.Vector3();
  let drag:
    | { id: number; button: number; x: number; y: number; moved: number; grip: boolean }
    | undefined;
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  canvas.addEventListener("pointerdown", (event) => {
    if (drag) return;
    canvas.setPointerCapture(event.pointerId);
    rig.settle();
    drag = {
      id: event.pointerId,
      button: event.button,
      x: event.clientX,
      y: event.clientY,
      moved: 0,
      grip: !!groundAt(event.clientX, event.clientY, anchor),
    };
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!drag || drag.id !== event.pointerId) {
      input.hover(tileAt(event.clientX, event.clientY), event.clientX, event.clientY);
      return;
    }
    const dx = event.clientX - drag.x,
      dy = event.clientY - drag.y;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (drag.moved < dragThreshold) return;
    if (!canvas.classList.contains("dragging")) {
      canvas.classList.add("dragging");
      input.leave();
    }
    if (drag.button === 0 && drag.grip) {
      // Keep the grabbed ground point under the pointer.
      const now = groundAt(event.clientX, event.clientY);
      if (now) rig.drag(anchor, now);
      rig.settle();
    } else if (drag.button === 1 || drag.button === 2) rig.turn(-dx * 0.006, dy * 0.005);
    invalidate();
  });
  const endDrag = (event: PointerEvent) => {
    if (!drag || drag.id !== event.pointerId) return;
    const { button } = drag;
    const click = drag.moved < dragThreshold && event.type === "pointerup";
    drag = undefined;
    canvas.classList.remove("dragging");
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    if (!click || (button !== 0 && button !== 2)) return;
    const tile = tileAt(event.clientX, event.clientY);
    if (!tile) return;
    if (button === 0) input.select(tile);
    else input.move(tile);
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("pointerleave", () => {
    if (!drag) input.leave();
  });
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      const delta = event.deltaMode === 1 ? event.deltaY * 33 : event.deltaY;
      aim(event.clientX, event.clientY);
      const surface = game.planning ? undefined : visibleHit()?.point;
      zoom(
        Math.exp(delta * 0.0015),
        surface ?? raycaster.ray.intersectPlane(ground, groundPoint) ?? undefined,
      );
    },
    { passive: false },
  );

  // --- Map interface for the game ----------------------------------------------------------
  const projected = new THREE.Vector3();
  // Keep a ground point (the settler, a focused tile) within the middle of the picture.
  function reveal(p: Point, centre = false) {
    projected.set(p.x + 0.5, 0, p.y + 0.5).project(camera);
    if (!centre && Math.abs(projected.x) < 0.7 && Math.abs(projected.y) < 0.7 && projected.z < 1)
      return;
    rig.lookAt(p.x + 0.5, p.y + 0.5);
    moved();
  }
  function sync() {
    if (display) display.hide.visible = !!trap?.furReady?.();
    world.sync();
    // Lets tests and tools read where unused materials lie.
    terrain.dataset.piles = game.cabins.map(pileLabel).filter(Boolean).join("; ");
    light.set(currentLight());
    labels.sync(game);
    effects.sync();
    shadowsChanged();
  }
  /** Dress the scene for a season and weather. */
  let look = plainLook;
  function setLook(next: SceneLook) {
    if (sameLook(look, next)) return;
    look = { ...next };
    terrain3d.setLook(look);
    river.setLook(look);
    world.setLook(look);
    light.setLook(look);
    weather.setLook(look);
    shadowsChanged();
  }
  function setHover(tile?: Point) {
    world.setHover(tile);
    invalidate();
  }
  /** Show the placement plan at `game.preview`, or hide it when `allowed` is undefined. */
  function setPreview(allowed: boolean | undefined, showModel: boolean) {
    ghost.set(allowed, showModel);
    invalidate();
  }
  function setFocus(tile?: Point) {
    world.setFocus(tile);
    if (tile) reveal(tile);
    invalidate();
  }

  /** Client coordinates of a point in the world, with the camera settled. */
  function screenAt(x: number, height: number, z: number) {
    // A window resize reaches the camera through a ResizeObserver a moment later; apply it
    // now so the answer matches what the next click will hit.
    resize();
    rig.settle();
    projected.set(x, height, z).project(camera);
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + ((projected.x + 1) / 2) * rect.width,
      y: rect.top + ((1 - projected.y) / 2) * rect.height,
    };
  }
  if (preview) previewControls(terrain, rig, moved);
  // A small hook for browser tests.
  Object.assign(window, {
    __cabin3d: {
      distant: world.distant,
      resources: () => ({
        ...renderer.info.memory,
        triangles: renderer.info.render.triangles,
        calls: renderer.info.render.calls,
      }),
      screenAt,
      /** Client coordinates of a tile's centre, such as "I9". */
      screenOf(code: string) {
        const tile = tilesByName.get(code.toUpperCase());
        if (!tile) throw Error("Unknown tile");
        return screenAt(tile.x + 0.5, 0, tile.y + 0.5);
      },
      camera: () => ({ ...rig.goal }),
      /** Move the camera at once, such as to look away from a label. */
      setCamera(framing: Partial<Framing>) {
        Object.assign(rig.goal, framing);
        rig.settle();
        moved();
      },
      contactAt: terrain3d.ground.contactAt,
      objects: world.objects,
      timber: (code: string) => {
        const tile = tilesByName.get(code);
        if (!tile) return null;
        const root = world
          .plotObject(plotTiles.indexOf(tile))
          ?.children.find((node) => node.userData.species);
        return root
          ? {
              species: root.userData.species,
              stage: root.userData.stage,
              leaves: root.getObjectByName("Oak leaves")?.visible,
            }
          : null;
      },
      woodland: () => {
        const oaks: string[] = [];
        world.pickables.traverse((node) => {
          if (node.name === "Woodland oak")
            oaks.push(
              coordinate({ x: Math.floor(node.position.x), y: Math.floor(node.position.z) }),
            );
        });
        return {
          oaks: oaks.sort(),
          bank: river.hook.state().textured,
          grass: scene.getObjectByName("Grass") instanceof THREE.InstancedMesh,
        };
      },
      pelts: () => {
        const poses: string[] = [];
        world.pickables.traverseVisible((node) => {
          if (node.userData.pelt) poses.push(node.userData.pelt);
        });
        return poses.sort();
      },
      preview: () => ({ cabin: !!exterior?.parent, fur: display?.hide.visible ?? false }),
      logs: () => ({ status: logStatus, instances: world.logs() }),
      cabinVertexCount: world.cabinVertexCount,
      river: river.hook,
      ghost: ghost.describe,
      hearth: effects.hearthGlow,
      /** The season and weather the scene shows, and how the ground, light and sky took it. */
      look: () => ({ ...look, ...weather.look(), ground: terrain3d.look(), light: light.look() }),
      /** Surface detail and what the settler is doing. */
      detail: () => ({
        ...terrain3d.detail(),
        rainCount: weather.count(),
        shadowSize: renderer.shadowMap.enabled ? light.sun.shadow.mapSize.x : 0,
        pose: world.pose(),
      }),
    },
  });

  // --- Building card pictures ------------------------------------------------------------
  // Each finished building is drawn once into an off-screen target, lit like a clear noon,
  // and copied into its card.
  const thumbScene = new THREE.Scene();
  thumbScene.add(new THREE.HemisphereLight(0xdfeaff, 0x4d5a35, 1.4));
  const thumbSun = new THREE.DirectionalLight(0xfff1d6, 2.2);
  thumbSun.position.set(-4, 8, 6);
  thumbScene.add(thumbSun);
  const thumbCamera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
  const thumbModel = new THREE.Mesh(undefined, modelMaterial);
  thumbScene.add(thumbModel);
  const bounds = new THREE.Sphere();
  /** Draw a finished building of `kind` into a card's canvas. */
  function thumbnail(target: HTMLCanvasElement, kind: Homestead["planKind"]) {
    const brush = target.getContext("2d");
    const { width, height } = target;
    if (!brush || !width || !height) return false;
    const geometry = finishedModel(kind, "south");
    thumbModel.geometry = geometry;
    geometry.computeBoundingSphere();
    bounds.copy(geometry.boundingSphere ?? bounds);
    // Look down from the south-east, as the default camera does, and fit the model.
    thumbCamera.aspect = width / height;
    const fov = THREE.MathUtils.degToRad(thumbCamera.fov) / 2;
    const fit = Math.min(fov, Math.atan(Math.tan(fov) * thumbCamera.aspect));
    const away = (bounds.radius / Math.sin(fit)) * 0.92;
    thumbCamera.position.set(0.45, 0.6, 1).normalize().multiplyScalar(away).add(bounds.center);
    thumbCamera.lookAt(bounds.center);
    thumbCamera.updateProjectionMatrix();
    const output = new THREE.WebGLRenderTarget(width, height);
    output.texture.colorSpace = THREE.SRGBColorSpace;
    const clear = renderer.getClearAlpha();
    renderer.setRenderTarget(output);
    renderer.setClearAlpha(0);
    renderer.clear();
    renderer.render(thumbScene, thumbCamera);
    const pixels = new Uint8Array(width * height * 4);
    renderer.readRenderTargetPixels(output, 0, 0, width, height, pixels);
    renderer.setRenderTarget(null);
    renderer.setClearAlpha(clear);
    output.dispose();
    // WebGL rows run bottom to top.
    const image = brush.createImageData(width, height);
    const row = width * 4;
    for (let y = 0; y < height; y++)
      image.data.set(pixels.subarray((height - 1 - y) * row, (height - y) * row), y * row);
    brush.putImageData(image, 0, 0);
    invalidate();
    return true;
  }

  moved();
  return {
    sync,
    setLook,
    setHover,
    setFocus,
    setPreview,
    /** The hearths' point lights, one per lit hearth, brightening from dusk. */
    hearthLights: effects.hearthLights,
    thumbnail,
    camera: { reveal, reset },
  };
}
