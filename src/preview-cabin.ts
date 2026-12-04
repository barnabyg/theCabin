import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { seeded } from "./scene3d-common";

// One atlas, one draw call. Crop inside the quadrant borders to avoid colour bleed.
// The sample exterior stays cached when the ordinary playable interior cuts away.
export function previewCabin(atlas: T.Texture) {
  const random = seeded(1750);
  const parts: T.BufferGeometry[] = [];
  type Surface = "oak" | "stone" | "shingle" | "iron" | "glass";
  function piece(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    surface: Surface = "oak",
    roll = 0,
    vertical = false,
    shade = 1,
  ) {
    const g = new RoundedBoxGeometry(w, h, d, 1, Math.min(0.012, w / 5, h / 5, d / 5));
    const uv = g.getAttribute("uv");
    const stone = surface === "stone",
      roof = surface === "shingle";
    const flat = surface === "iron" || surface === "glass";
    const spanX = flat ? 0.001 : roof ? 0.063 : Math.min(0.96, Math.max(w, d, h) * 0.55);
    const spanY = flat
      ? 0.001
      : roof
        ? 0.115
        : stone
          ? Math.min(0.96, h * 0.9)
          : Math.min(0.35, (vertical ? w : h) * 0.65);
    // Sample the face of a shake between courses. Geometry supplies the overlap.
    const u = random() * (0.96 - spanX),
      v = roof ? [0.19, 0.41, 0.645][Math.floor(random() * 3)] : random() * (0.96 - spanY);
    const tint = new T.Color(
      surface === "iron" ? 0x49403a : surface === "glass" ? 0x344454 : 0xffffff,
    ).multiplyScalar(shade * (0.74 + random() * 0.36));
    const colors = [];
    for (let i = 0; i < uv.count; i++) {
      const a = uv.getX(i),
        b = uv.getY(i);
      uv.setXY(
        i,
        (roof ? 0.5 : 0) + 0.01 + 0.5 * (u + spanX * (vertical || roof ? b : a)),
        (stone ? 0 : 0.5) + 0.01 + 0.5 * (v + spanY * (vertical || roof ? a : b)),
      );
      colors.push(tint.r, tint.g, tint.b);
    }
    g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    parts.push(g.rotateZ(roll).translate(x, y, z));
  }
  // Sill, threshold and squared courses with projecting alternating ends.
  piece(0, 0.063, 0, 2.78, 0.14, 1.82, "stone");
  piece(0, 0.054, 1.01, 0.66, 0.1, 0.26, "stone");
  for (let i = 0; i < 9; i++) {
    const y = 0.19 + i * 0.1,
      extra = i % 2 ? 0.06 : 0;
    piece(0, y, -0.86, 2.94 + extra, 0.099, 0.125);
    for (const side of [-1, 1]) {
      piece(side * 1.32, y, 0, 0.13, 0.099, 1.99 - extra);
      if (i < 8) piece(side * 0.86, y, 0.86, 1.21 + extra / 2, 0.099, 0.125);
    }
  }
  piece(0, 0.99, 0.86, 2.94, 0.1, 0.13);
  // Board door, jambs, iron straps, latch and pegs.
  for (let i = 0; i < 6; i++)
    piece((i - 2.5) * 0.088, 0.53, 0.877, 0.087, 0.8, 0.065, "oak", 0, true, 0.68);
  for (const s of [-1, 1]) {
    piece(s * 0.29, 0.53, 0.92, 0.068, 0.85, 0.085, "oak", 0, true);
    piece(-0.114, 0.53 + s * 0.26, 0.917, 0.29, 0.032, 0.014, "iron");
    for (const x of [-0.21, -0.1, -0.012])
      piece(x, 0.53 + s * 0.26, 0.927, 0.012, 0.012, 0.009, "iron");
  }
  piece(0.18, 0.5, 0.93, 0.105, 0.021, 0.038, "iron");
  for (const x of [-0.85, 0.85]) {
    piece(x, 0.62, 0.93, 0.43, 0.44, 0.016, "glass");
    for (const side of [-1, 1]) {
      const centre = x + side * 0.35;
      for (const offset of [-0.05, 0.05])
        piece(centre + offset, 0.62, 0.945, 0.098, 0.44, 0.033, "oak", 0, true, 0.64);
      for (const y of [0.47, 0.77]) {
        piece(centre, y, 0.97, 0.2, 0.035, 0.023, "oak", 0, false, 0.82);
        piece(centre - side * 0.083, y, 0.986, 0.052, 0.018, 0.01, "iron");
      }
    }
    for (const s of [-1, 0, 1]) {
      piece(x + s * 0.216, 0.62, 0.958, s ? 0.04 : 0.014, 0.45, 0.04, "oak", 0, true);
      piece(x, 0.62 + s * 0.215, 0.96, 0.47, s ? 0.042 : 0.015, s < 0 ? 0.11 : 0.04);
    }
  }
  // Tapered gables and individually overlapping courses of split shakes.
  const angle = Math.atan(0.56);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++)
      piece(0, 1.08 + i * 0.08, side * 0.86, 2.72 - i * 0.3, 0.081, 0.095);
    piece(side * 0.77, 1.332, 0, 1.78, 0.06, 2.15, "oak", -side * angle);
    for (let row = 0; row < 10; row++) {
      const offset = 0.08 + row * 0.155;
      for (let j = 0; j < 14; j++) {
        const z = (j - 6.5) * 0.154 + (row % 2) * 0.038;
        piece(
          side * offset,
          1.825 - offset * 0.56 + random() * 0.007,
          z,
          0.22 + random() * 0.024,
          0.032,
          0.153,
          "shingle",
          -side * (angle + 0.055),
          false,
          0.86,
        );
      }
    }
  }
  piece(0, 1.846, 0, 0.125, 0.085, 2.24);
  // Fieldstone stack, projecting cap and dark open flue.
  piece(0.97, 1.45, -0.5, 0.38, 1.03, 0.35, "stone");
  piece(0.97, 1.98, -0.5, 0.43, 0.065, 0.4, "stone");
  piece(0.97, 2.014, -0.5, 0.27, 0.008, 0.24, "iron");
  const mesh = new T.Mesh(
    mergeGeometries(parts),
    new T.MeshStandardMaterial({
      map: atlas,
      bumpMap: atlas,
      bumpScale: 0.009,
      roughness: 0.92,
      vertexColors: true,
    }),
  );
  mesh.name = "Preview cabin exterior";
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.position.set(8.5, 0, 4);
  return mesh;
}
