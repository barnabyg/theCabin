import * as THREE from "three";
import type { Vertex } from "./map-camera";
import type { Mesh } from "./map-mesh";

// Shared helpers for the 3D view: geometry from the game's Mesh models, textures and ground marks.

/** Flatten Mesh faces into one vertex-coloured triangle list, optionally moving each mesh. */
export function geometryOf(meshes: Mesh[], transform?: (v: Vertex, mesh: number) => Vertex) {
  const positions: number[] = [],
    colors: number[] = [];
  const color = new THREE.Color();
  for (const [index, mesh] of meshes.entries())
    for (const face of mesh.raw) {
      const vs = transform ? face.vertices.map((v) => transform(v, index)) : face.vertices;
      color.setHex(face.color, THREE.SRGBColorSpace);
      for (let i = 1; i + 1 < vs.length; i++)
        for (const v of [vs[0], vs[i], vs[i + 1]]) {
          positions.push(v[0], v[1], v[2]);
          colors.push(color.r, color.g, color.b);
        }
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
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
  siteFill: flat(0xf3e0a7, 0.2),
  siteEdge: flat(0x897951, 0.9),
  blueprintFill: flat(0x486360, 0.38),
  blueprintEdge: flat(0xf5e5b6, 0.95),
  toClear: flat(0xc48034, 0.45),
  storageFill: flat(0x5db4bb, 0.38),
  storageEdge: flat(0x94e1dc, 1),
  selected: flat(0xfff0b7, 0.95),
  hoverFill: flat(0xfff4c4, 0.2),
  hoverEdge: flat(0xfff8dc, 1),
  focus: flat(0xfff3bc, 1),
  route: flat(0xfff8dc, 0.95),
};
