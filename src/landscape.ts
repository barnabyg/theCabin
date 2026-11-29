import type { Campaign } from "./campaign";
import {
  buildingMaterials,
  Cabin,
  cabinStageCount,
  footprintTiles,
  obstructionAt,
  planSize,
  type Facing,
} from "./cabin";
import { camera, cameraMatrix, eyeX, project, view } from "./map-camera";
import { groundPath, markGround, paintMapCoordinates, paintTerrain } from "./map-terrain";
import {
  cabinModel,
  cabinPiles,
  pileSpot,
  pine,
  plotModel,
  risingCabinModel,
  settler,
  siteModel,
} from "./map-models";
import { loadMapArt, type MapArt } from "./map-art";
import type { Effects } from "./effects";
import { COLS, coordinate, type Homestead, type Point, walkRoute } from "./world";

function groundDisc(
  ctx: CanvasRenderingContext2D,
  x: number,
  z: number,
  height: number,
  radius: number,
  depth: number,
  color: string,
) {
  const path = new Path2D();
  for (let i = 0; i < 24; i++) {
    const angle = (i * Math.PI) / 12;
    const p = project([x + radius * Math.cos(angle), height, z + depth * Math.sin(angle)]);
    if (i === 0) path.moveTo(p.x, p.y);
    else path.lineTo(p.x, p.y);
  }
  path.closePath();
  ctx.fillStyle = color;
  ctx.fill(path);
  return path;
}

function hatchTile(ctx: CanvasRenderingContext2D, tile: Point, fill: string, stroke: string) {
  markGround(ctx, tile.x, tile.y, 1, 1, fill, stroke);
  for (const dx of [0.15, 0.85]) {
    groundPath(ctx, [
      [tile.x + dx, 0, tile.y + 0.15],
      [tile.x + 1 - dx, 0, tile.y + 0.85],
    ]);
    ctx.stroke();
  }
}

function finishedCabinModel(origin: Point, facing: Facing) {
  const cabin = new Cabin(origin, facing);
  cabin.stage = cabinStageCount;
  return cabinModel(cabin, false);
}

// Lets tests and tools read where unused materials lie, such as "K4 · 2 logs at L5".
function pileLabel(cabin: Cabin) {
  const parts = buildingMaterials
    .filter((material) => cabin.unused(material))
    .map((material) => {
      const [x, , z] = pileSpot(cabin, material);
      const tile = coordinate({ x: Math.floor(x), y: Math.floor(z) });
      const count = cabin.unused(material);
      return `${count} ${material === "logs" && count === 1 ? "log" : material} at ${tile}`;
    });
  return parts.length ? `${coordinate(cabin.origin)} · ${parts.join(", ")}` : "";
}

export function startLandscape(
  game: Homestead,
  currentSeason: () => Campaign["season"] | undefined,
  syncCamera: () => void,
  effects?: Pick<Effects, "draw" | "falling" | "rising">,
) {
  const container = document.getElementById("terrain");
  if (!container) throw new Error("Missing terrain container");
  const terrain: HTMLElement = container;
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  terrain.append(canvas);
  const ctx = canvas.getContext("2d");
  const background = document.createElement("canvas");
  const ground = background.getContext("2d");
  if (!ctx || !ground) throw new Error("Canvas drawing is unavailable");
  const ghost = document.createElement("canvas");
  let preview: { allowed: boolean; showModel: boolean } | undefined;
  let hover: Point | undefined;
  const hitRegions: { outline: Path2D; tile?: Point }[] = [];
  let art: MapArt | undefined;
  let paintedArt: MapArt | undefined;
  let paintedSeason: Campaign["season"] | undefined;
  let paintedCamera = "";

  function paint() {
    if (!ctx || !ground || !canvas.clientWidth) return;
    syncCamera();
    const scale = (canvas.clientWidth * window.devicePixelRatio) / view.width;
    const width = Math.max(1, Math.round(view.width * scale)),
      height = Math.max(1, Math.round(view.height * scale));
    const season = currentSeason();
    const framing = `${camera.zoom},${camera.left},${camera.top}`;
    if (
      background.width !== width ||
      background.height !== height ||
      paintedArt !== art ||
      paintedSeason !== season ||
      paintedCamera !== framing
    ) {
      background.width = canvas.width = width;
      background.height = canvas.height = height;
      ground.setTransform(cameraMatrix(width, height));
      paintTerrain(ground, art?.clearing, season);
      paintedSeason = season;
      paintedArt = art;
      paintedCamera = framing;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(background, 0, 0);
    ctx.setTransform(cameraMatrix(width, height));
    const objects: { south: number; draw: () => Path2D; tile?: Point }[] = [];
    if (game.storage)
      markGround(ctx, game.storage.x, game.storage.y, 1, 1, "rgba(93,180,187,.38)", "#94e1dc", 3);
    let floor = 0;
    let settlerDepth = Infinity;
    const piles: string[] = [];
    for (const cabin of game.cabins) {
      const { x, y: z } = cabin.origin;
      const { width, height } = cabin.size;
      const pile = pileLabel(cabin);
      if (pile) {
        piles.push(pile);
        // The heaps lie outside the doorway wall, so they cover it unless it faces away.
        const hidden = cabin.facing === "east" && x + width >= eyeX;
        objects.push({
          south: z + height - (hidden ? 0.13 : 0.11),
          draw: () => cabinPiles(cabin).draw(ctx, art?.materials),
        });
      }
      if (cabin.stage) {
        const inside = cabin.contains(game.position);
        if (inside) floor = 0.13;
        if (cabin.facing === "south")
          groundDisc(ctx, x + 1.6, z + 1.14, 0, 1.54, 0.96, "rgba(54,70,50,.23)");
        else groundDisc(ctx, x + 1.14, z + 1.4, 0, 0.96, 1.54, "rgba(54,70,50,.23)");
        const south = z + height - 0.12;
        if (
          cabin.walled &&
          game.position.y < z &&
          game.position.x >= x &&
          game.position.x < x + width
        )
          settlerDepth = Math.min(settlerDepth, south);
        objects.push({
          south,
          draw: () =>
            risingCabinModel(cabin, inside, effects?.rising(cabin) ?? 1).draw(ctx, art?.materials),
        });
      } else {
        markGround(ctx, x, z, width, height, "rgba(72,99,96,.38)", "#f5e5b6");
        // Tiles still to clear on a blueprint reserved over trees or rock.
        for (const tile of footprintTiles(cabin.origin, cabin.size))
          if (obstructionAt(game, tile, cabin) || game.plot(tile).stock.logs)
            hatchTile(ctx, tile, "rgba(196,128,52,.4)", "#ffe1a8");
        for (const [left, right] of [
          [x, x + width],
          [x + width, x],
        ]) {
          groundPath(ctx, [
            [left, 0, z],
            [right, 0, z + height],
          ]);
          ctx.stroke();
        }
      }
    }
    for (const [i, plot] of game.plots.entries()) {
      const x = (i % COLS) + 0.5,
        z = Math.floor(i / COLS) + 0.5;
      // A freshly felled tree tips over before its stump and logs appear.
      const fall = plot.timber === "Stump" ? effects?.falling(i) : undefined;
      const drawPine = () =>
        art
          ? art.pines[i % 3].draw(ctx, x, z + 0.22, 1.24 + (i % 5) * 0.036)
          : pine(x, z + 0.22, i).draw(ctx);
      if (plot.timber === "Tree") {
        groundDisc(ctx, x + 0.14, z + 0.25, 0, 0.43, 0.26, "rgba(53,75,55,.26)");
        objects.push({
          south: z + 0.22,
          draw: drawPine,
          tile: { x: Math.floor(x), y: Math.floor(z) },
        });
      } else if (fall !== undefined) {
        objects.push({
          south: z + 0.22,
          draw: () => {
            const root = project([x, 0, z + 0.22]);
            ctx.save();
            ctx.translate(root.x, root.y);
            ctx.rotate(fall * 1.45);
            ctx.translate(-root.x, -root.y);
            ctx.globalAlpha = Math.min(1, (1 - fall) * 6);
            drawPine();
            ctx.restore();
            return new Path2D();
          },
        });
        continue;
      }
      if (plot.site && plot.site.kind !== "Garden" && !plot.site.complete)
        markGround(ctx, x - 0.4, z - 0.38, 0.8, 0.76, "rgba(72,99,96,.38)", "#f5e5b6");
      if (
        plot.rawStone ||
        plot.site ||
        plot.timber === "Stump" ||
        Object.values(plot.stock).some(Boolean)
      ) {
        const cabin = game.cabins.find(
          (c) => c.stage && c.contains({ x: Math.floor(x), y: Math.floor(z) }),
        );
        if (cabin?.roofed && !cabin.contains(game.position)) continue;
        const south = cabin ? cabin.origin.y + cabin.size.height - 0.1 : z + 0.32;
        const site = plot.site?.kind === "Garden" ? undefined : plot.site;
        const growth = site && effects?.rising(site);
        const raised = cabin ? 0.13 : 0;
        objects.push({
          south,
          draw: () => {
            const mesh = plotModel(plot, x, z, raised);
            // A finished outbuilding grows over the ground mark it replaces.
            if (site && growth !== undefined)
              mesh.rise(
                plotModel(plot, x, z, raised, { ...site, complete: false, delivered: 0 }),
                growth,
              );
            return mesh.draw(ctx, art?.materials);
          },
        });
      }
    }
    if (!game.planning) {
      ctx.setLineDash([6, 4]);
      markGround(
        ctx,
        game.selected.x,
        game.selected.y,
        1,
        1,
        "rgba(255,237,181,.09)",
        "#fff0b7",
        2.5,
      );
      ctx.setLineDash([]);
    }
    if (hover && !game.planning) paintHover(ctx, hover);
    const x = game.position.x + 0.5,
      z = game.position.y + 0.57;
    // A stable sort draws the settler immediately before a nearer cabin, after intervening pines.
    objects.unshift({
      south: settlerDepth,
      tile: game.position,
      draw: () => {
        // The locator selects the settler. Plots behind the upright figure remain targetable.
        const locator = groundDisc(ctx, x, z, floor, 0.235, 0.17, "#ffe8a9");
        groundDisc(ctx, x, z, floor + 0.005, 0.19, 0.12, "#726c49");
        if (art) art.settler.draw(ctx, x, z, 0.84, floor + 0.01);
        else settler(x, z, floor + 0.01).draw(ctx);
        return locator;
      },
    });
    if (game.planning && preview) {
      markPlanGround(ctx, preview.allowed);
      if (preview.showModel) {
        paintGhost(preview.allowed);
        const { height } = planSize(game.planKind, game.planFacing);
        // Sort the ghost like the finished building so nearer pines still cover it.
        objects.push({
          south: game.planKind === "Cabin" ? game.preview.y + height - 0.12 : game.preview.y + 0.82,
          draw: () => {
            ctx.save();
            ctx.globalAlpha = 0.72;
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.drawImage(ghost, 0, 0);
            ctx.restore();
            return new Path2D();
          },
        });
      }
    }
    terrain.dataset.piles = piles.join("; ");
    hitRegions.length = 0;
    for (const { draw, tile } of objects.sort((a, b) => a.south - b.south))
      hitRegions.push({ outline: draw(), tile });
    effects?.draw(ctx);

    paintMapCoordinates(ctx);
    hitRegions.reverse();
  }
  // Outline the hovered tile and, when the day allows it, the route the settler would walk.
  function paintHover(ctx: CanvasRenderingContext2D, tile: Point) {
    const { minutes } = game.walkJob(tile);
    if (minutes && minutes <= game.daylight) {
      groundPath(
        ctx,
        walkRoute(game.position, tile).map(({ x, y }): [number, number, number] => [
          x + 0.5,
          0,
          y + 0.5,
        ]),
      );
      ctx.setLineDash([2, 7]);
      ctx.lineCap = "round";
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#fff8dc";
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.lineCap = "butt";
    }
    markGround(ctx, tile.x, tile.y, 1, 1, "rgba(255,244,196,.18)", "#fff8dc", 3);
  }
  function setHover(tile?: Point) {
    hover = tile && { ...tile };
  }
  function setPreview(allowed: boolean | undefined, showModel: boolean) {
    preview = allowed === undefined ? undefined : { allowed, showModel };
  }
  // Render the finished building, textured, into a canvas the size of the map.
  // A light tint and the ground outline say whether it can be placed. The canvas matches
  // the map pixels so the ghost stays sharp at every zoom.
  function paintGhost(allowed: boolean) {
    const brush = ghost.getContext("2d");
    if (!brush || !canvas.width) return;
    ghost.width = canvas.width;
    ghost.height = canvas.height;
    brush.setTransform(cameraMatrix(canvas.width, canvas.height));
    const kind = game.planKind;
    const { x, y } = game.preview;
    const mesh =
      kind === "Cabin"
        ? finishedCabinModel(game.preview, game.planFacing)
        : siteModel({ kind, complete: true, delivered: 0, stored: 0 }, x + 0.5, y + 0.5);
    const outline = mesh.draw(brush, art?.materials);
    brush.globalCompositeOperation = "source-atop";
    brush.fillStyle = allowed ? "rgba(120,255,170,.14)" : "rgba(255,80,60,.34)";
    brush.fill(outline);
    brush.globalCompositeOperation = "source-over";
  }
  function markPlanGround(ctx: CanvasRenderingContext2D, allowed: boolean) {
    const size = planSize(game.planKind, game.planFacing);
    markGround(
      ctx,
      game.preview.x,
      game.preview.y,
      size.width,
      size.height,
      allowed ? "rgba(97,223,146,.22)" : "rgba(212,70,52,.24)",
      allowed ? "#a8ffcb" : "#ff9687",
      3,
    );
    for (const tile of footprintTiles(game.preview, size))
      if (obstructionAt(game, tile)) hatchTile(ctx, tile, "rgba(164,66,35,.45)", "#ffe5c0");
  }
  new ResizeObserver(paint).observe(canvas);
  void loadMapArt()
    .then((loaded) => {
      art = loaded;
      paint();
    })
    .catch(() => {
      // The geometry and tile controls remain usable when bitmap decoding fails.
    });
  // Hit regions are in view units. Read the camera at the moment of the click,
  // because a scroll may not have repainted yet.
  function pickObject(event: MouseEvent) {
    if (!ctx) return;
    syncCamera();
    const bounds = canvas.getBoundingClientRect();
    const x =
      camera.left + ((event.clientX - bounds.left) * view.width) / bounds.width / camera.zoom;
    const y =
      camera.top + ((event.clientY - bounds.top) * view.height) / bounds.height / camera.zoom;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const tile = hitRegions.find((region) => ctx.isPointInPath(region.outline, x, y))?.tile;
    ctx.restore();
    return tile;
  }
  // Draw a finished building, fitted to a small card canvas, with the map's own camera.
  // Returns whether the textured materials were available.
  function thumbnail(target: HTMLCanvasElement, kind: Homestead["planKind"]) {
    const brush = target.getContext("2d");
    if (!brush) return true;
    const size = planSize(kind);
    const origin = { x: Math.round(eyeX - size.width / 2), y: 3 };
    // Rough model heights and insets in tiles, so each building fills its card.
    const height = { Cabin: 1.9, Garden: 0.3, Well: 0.8, Pantry: 0.72, "Covered woodpile": 0.66 }[
      kind
    ];
    const inset = kind === "Cabin" ? 0 : 0.08;
    const corners = [0, height].flatMap((h) =>
      [inset, size.width - inset].flatMap((dx) =>
        [inset, size.height - inset].map((dz) => project([origin.x + dx, h, origin.y + dz])),
      ),
    );
    const left = Math.min(...corners.map((p) => p.x)),
      right = Math.max(...corners.map((p) => p.x)),
      top = Math.min(...corners.map((p) => p.y)),
      bottom = Math.max(...corners.map((p) => p.y));
    const pad = 4 * (target.width / 120);
    const scale = Math.min(
      (target.width - 2 * pad) / (right - left),
      (target.height - 2 * pad) / (bottom - top),
    );
    brush.setTransform(1, 0, 0, 1, 0, 0);
    brush.clearRect(0, 0, target.width, target.height);
    brush.setTransform(
      scale,
      0,
      0,
      scale,
      (target.width - scale * (left + right)) / 2,
      (target.height - scale * (top + bottom)) / 2,
    );
    const mesh =
      kind === "Cabin"
        ? finishedCabinModel(origin, "south")
        : siteModel(
            { kind, complete: true, delivered: 0, stored: 0 },
            origin.x + 0.5,
            origin.y + 0.5,
          );
    mesh.draw(brush, art?.materials);
    return !!art;
  }
  return { paint, pickObject, setPreview, setHover, redraw: paint, thumbnail };
}
