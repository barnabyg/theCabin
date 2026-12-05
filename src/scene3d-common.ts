import * as THREE from "three";
import type { Mesh, Vertex } from "./mesh";

// Shared helpers for the 3D view: geometry from the game's Mesh models, textures and ground marks.

/** Flatten Mesh faces into one vertex-coloured triangle list, optionally moving each mesh. */
export function geometryOf(meshes: Mesh[], transform?: (v: Vertex, mesh: number) => Vertex) {
  const positions: number[] = [],
    colors: number[] = [];
  // Only meshes with exposed produce or water need the optional snow mask.
  let shed: number[] | undefined;
  const color = new THREE.Color();
  for (const [index, mesh] of meshes.entries())
    for (const face of mesh.raw) {
      if (face.shedSnow && !shed) shed = new Array(positions.length / 3).fill(0);
      const vs = transform ? face.vertices.map((v) => transform(v, index)) : face.vertices;
      color.setHex(face.color, THREE.SRGBColorSpace);
      for (let i = 1; i + 1 < vs.length; i++)
        for (const v of [vs[0], vs[i], vs[i + 1]]) {
          positions.push(v[0], v[1], v[2]);
          shed?.push(Math.round((face.shedSnow ?? 0) * 255));
          colors.push(color.r, color.g, color.b);
        }
    }
  const faceVertices = positions.length / 3;
  // Foliage cards follow the faces as a second group, drawn with the foliage material.
  const uvs: number[] = new Array(faceVertices * 2).fill(0),
    cardNormals: number[] = [];
  const normal = new THREE.Vector3(),
    out = new THREE.Vector3();
  for (const [index, mesh] of meshes.entries())
    for (const card of mesh.cards) {
      const move = (v: Vertex) => (transform ? transform(v, index) : v);
      const centre = move(card.centre);
      const u0 = card.picture === "needles" ? 0 : 0.5;
      color.setHex(card.color, THREE.SRGBColorSpace);
      const corner = (v: Vertex, u: number, t: number) => {
        const at = move(v);
        positions.push(at[0], at[1], at[2]);
        colors.push(color.r, color.g, color.b);
        uvs.push(u0 + u * 0.5, t);
        // Lit as one soft volume: outward from the crown's centre, leaning up to the sky.
        out.set(at[0] - centre[0], (at[1] - centre[1]) * 0.6, at[2] - centre[2]).normalize();
        normal.set(0, 1, 0).multiplyScalar(0.45).add(out).normalize();
        cardNormals.push(normal.x, normal.y, normal.z);
      };
      const last = card.left.length - 1;
      for (let i = 0; i < last; i++) {
        const t0 = i / last,
          t1 = (i + 1) / last;
        corner(card.left[i], 0, t0);
        corner(card.right[i], 1, t0);
        corner(card.right[i + 1], 1, t1);
        corner(card.left[i], 0, t0);
        corner(card.right[i + 1], 1, t1);
        corner(card.left[i + 1], 0, t1);
      }
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  if (shed) {
    const mask = new Uint8Array(positions.length / 3);
    mask.set(shed);
    geometry.setAttribute("shedSnow", new THREE.Uint8BufferAttribute(mask, 1, true));
  }
  geometry.computeVertexNormals();
  if (cardNormals.length) {
    const normals = geometry.getAttribute("normal");
    for (let i = 0; i < cardNormals.length / 3; i++)
      normals.setXYZ(
        faceVertices + i,
        cardNormals[i * 3],
        cardNormals[i * 3 + 1],
        cardNormals[i * 3 + 2],
      );
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.addGroup(0, faceVertices, 0);
    geometry.addGroup(faceVertices, cardNormals.length / 3, 1);
  }
  return geometry;
}
// Some faces are modelled for one side only, so draw both.
export const modelMaterial = new THREE.MeshLambertMaterial({
  vertexColors: true,
  side: THREE.DoubleSide,
});
export function solid(geometry: THREE.BufferGeometry) {
  const object = new THREE.Mesh(geometry, modelMaterial);
  object.castShadow = object.receiveShadow = true;
  return object;
}

// Seeded so the forest and textures are the same on every load.
export function seeded(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}
export function canvasTexture(
  size: number,
  anisotropy: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Canvas drawing is unavailable");
  paint(ctx);
  const texture = new THREE.CanvasTexture(c);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = anisotropy;
  return texture;
}

export function plane(
  x0: number,
  z0: number,
  x1: number,
  z1: number,
  y: number,
  material: THREE.Material,
) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
  mesh.receiveShadow = true;
  return mesh;
}
// --- Ground marks ------------------------------------------------------------------------
const quad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0.5);
const frames = new Map<string, THREE.BufferGeometry>();
/** An outline band just inside a w × d rectangle whose north-west corner is the origin. */
function frameGeometry(w: number, d: number, band = 0.05) {
  const key = `${w},${d},${band}`;
  let geometry = frames.get(key);
  if (geometry) return geometry;
  const strips = [
    [0, 0, w, band],
    [0, d - band, w, band],
    [0, band, band, d - 2 * band],
    [w - band, band, band, d - 2 * band],
  ];
  const positions: number[] = [];
  for (const [x, z, sw, sd] of strips)
    positions.push(
      ...[x, 0, z, x, 0, z + sd, x + sw, 0, z + sd],
      ...[x, 0, z, x + sw, 0, z + sd, x + sw, 0, z],
    );
  geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  frames.set(key, geometry);
  return geometry;
}
const flat = (color: number, opacity: number) =>
  new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
/** A translucent fill with an outline, lying on the ground. */
export function groundMark(
  x: number,
  z: number,
  w: number,
  d: number,
  fill: THREE.Material | undefined,
  edge: THREE.Material,
  band = 0.05,
  lift = 0.012,
) {
  const group = new THREE.Group();
  if (fill) {
    const area = new THREE.Mesh(quad, fill);
    area.scale.set(w, 1, d);
    group.add(area);
  }
  group.add(new THREE.Mesh(frameGeometry(w, d, band), edge));
  group.position.set(x, lift, z);
  group.renderOrder = 1;
  return group;
}
export const marks = {
  blueprintFill: flat(0x486360, 0.38),
  blueprintEdge: flat(0xf5e5b6, 0.95),
  toClear: flat(0xc48034, 0.45),
  storageFill: flat(0x5db4bb, 0.38),
  storageEdge: flat(0x94e1dc, 1),
  selected: flat(0xfff0b7, 0.95),
  hoverFill: flat(0xfff4c4, 0.2),
  hoverEdge: flat(0xfff8dc, 1),
  focus: flat(0xfff3bc, 1),
};
