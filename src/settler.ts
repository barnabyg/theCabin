import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Original hand-authored sections in centimetres, local to each joint. The standing
// figure faces +Z. Match the existing doorway and tool scale (about 3 m per tile).
// These profiles and the deterministic surface generator are the editable source.
// The game builds them directly, with no external art or export step.
export const cm = 0.00335;
type Point = [number, number, number];
type Section = [height: number, width: number, depth: number, forward?: number];
const tau = Math.PI * 2;

function grain(woven: boolean) {
  const size = 256;
  const pixels = new Uint8Array(size * size * 4);
  let seed = 1147;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const thread = woven
        ? 14 * Math.sin((x * tau) / 4) * Math.cos((y * tau) / 8) + 10 * Math.sin((y * tau) / 4)
        : 0;
      const mottling =
        7 * Math.sin(((x + 8 * Math.sin((y * tau) / 64)) * tau) / 32) +
        4 * Math.cos(((x + y) * tau) / 64);
      const value = Math.min(255, 211 + thread + mottling + 46 * (seed / 4294967296 - 0.5));
      pixels.set([value, value, value, 255], (y * size + x) * 4);
    }
  const texture = new T.DataTexture(pixels, size, size);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

export function settlerParts() {
  const weave = grain(true),
    hide = grain(false);
  function surface(color: number, map: T.Texture | null = hide, roughness = 0.87, metalness = 0) {
    return new T.MeshStandardMaterial({
      color,
      map,
      bumpMap: map,
      bumpScale: 0.09,
      roughness,
      metalness,
      side: T.DoubleSide,
    });
  }
  const linen = surface(0xe4ceaa, weave),
    seam = surface(0xb89a72, weave);
  const wool = surface(0xb35133, weave),
    edging = surface(0x692b1e, weave);
  const breeches = surface(0x69533d, weave),
    scarf = surface(0x51766c, weave);
  const leather = surface(0x67432d, hide, 0.58),
    sole = surface(0x281c17),
    welt = surface(0x936341);
  const felt = surface(0x74573b, weave),
    brass = surface(0xd4a657, null, 0.42, 0.42);
  const skin = surface(0xd49870),
    flush = surface(0xbb7355),
    lip = surface(0x844232);
  const hair = surface(0x593521),
    locks = surface(0x805036),
    dark = surface(0x251916);
  const ivory = surface(0xe8d6b8, null),
    iris = surface(0x576158, null),
    iron = surface(0x798180, hide, 0.42, 0.45);
  const batches = new Map<T.Material, T.BufferGeometry[]>();
  function add(mat: T.Material, g: T.BufferGeometry) {
    if (!batches.has(mat)) batches.set(mat, []);
    batches.get(mat)?.push(g);
  }
  // Batch by finish within each moving joint, including small stitches and curls.
  function finish(origin = 0) {
    const group = new T.Group();
    group.scale.setScalar(cm);
    for (const [mat, parts] of batches) {
      const mesh = new T.Mesh(mergeGeometries(parts).translate(0, -origin, 0), mat);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.userData.settler = true;
      group.add(mesh);
      for (const g of parts) g.dispose();
    }
    batches.clear();
    return group;
  }
  // Both resolutions use the same joint origins and finishes. Only build the
  // second set when the camera crosses the quality-dependent detail boundary.
  let distant = false;
  const switches: (() => void)[] = [];
  function joint(make: () => T.Group) {
    const mount = new T.Group();
    let near: T.Group | undefined, far: T.Group | undefined;
    function update() {
      mount.clear();
      if (distant) {
        far ??= make();
        mount.add(far);
      } else {
        near ??= make();
        mount.add(near);
      }
    }
    update();
    switches.push(update);
    return mount;
  }
  function setDistant(value: boolean) {
    if (value === distant) return;
    distant = value;
    for (const update of switches) update();
  }
  function oval(mat: T.Material, at: Point, radii: Point, tilt = 0) {
    add(
      mat,
      new T.SphereGeometry(1, distant ? 6 : 16, distant ? 4 : 12)
        .scale(...radii)
        .rotateZ(tilt)
        .translate(...at),
    );
  }
  function cord(mat: T.Material, r: number, ...points: Point[]) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    add(
      mat,
      new T.TubeGeometry(
        path,
        Math.max(2, points.length * (distant ? 1 : 3)),
        r,
        distant ? 3 : 7,
        false,
      ),
    );
  }
  // Loft oval cross sections. Displace the surface for drape, hat curl and facial
  // planes. Duplicate only the rear UV seam, averaging its normals for smooth light.
  function loft(
    mat: T.Material,
    rows: Section[],
    fold = 0,
    shape?: (p: T.Vector3, a: number) => void,
  ) {
    const n = distant ? 12 : 64,
      positions: number[] = [],
      uv: number[] = [],
      indices: number[] = [];
    const p = new T.Vector3();
    let length = 0;
    for (let j = 0; j < rows.length; j++) {
      const [y, w, d, z = 0] = rows[j];
      if (j) length += Math.hypot(y - rows[j - 1][0], w - rows[j - 1][1]);
      for (let i = 0; i <= n; i++) {
        const a = (i * tau) / n - Math.PI;
        const ripple =
          Math.min(w, d, 1) *
          fold *
          (0.54 * Math.sin(9 * a + y * 0.08) +
            0.28 * Math.cos(15 * a - y * 0.12) +
            0.18 * Math.sin(5 * a + y * 0.18));
        p.set(Math.sin(a) * (w + ripple), y, z + Math.cos(a) * (d + ripple));
        shape?.(p, a);
        positions.push(p.x, p.y, p.z);
        uv.push(
          (i / n) * Math.max(1, Math.round((rows[Math.floor(rows.length / 2)][1] * tau) / 24)),
          length / 24,
        );
        if (i < n && j < rows.length - 1) {
          const k = j * (n + 1) + i;
          indices.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    const normals = g.getAttribute("normal");
    for (let j = 0; j < rows.length; j++) {
      const k = j * (n + 1);
      p.fromBufferAttribute(normals, k)
        .add(new T.Vector3().fromBufferAttribute(normals, k + n))
        .normalize();
      for (const i of [k, k + n]) normals.setXYZ(i, p.x, p.y, p.z);
    }
    add(mat, g);
  }

  function thigh() {
    loft(
      breeches,
      [
        [-50, 0, 0],
        [-49, 6, 7, 1],
        [-45, 7, 7.5, 1],
        [-43, 6.4, 6.8],
        [-40, 8, 8],
        [-35, 7.6, 8.5],
        [-17, 8.6, 9.4],
        [-8, 8, 8.7],
        [0, 7.6, 8],
        [5, 7, 8],
      ],
      0.6,
    );
    return finish();
  }
  function shin() {
    oval(breeches, [0, -44, 0], [6.5, 7, 7]);
    loft(
      leather,
      [
        [-81, 0, 0],
        [-80, 5, 6],
        [-76, 5.2, 6.6],
        [-74, 4.8, 6],
        [-72, 5.8, 6.7],
        [-70, 5, 6],
        [-60, 6.3, 7],
        [-51, 6.9, 7.7],
        [-48, 7.1, 7.6],
      ],
      0.2,
    );
    loft(
      leather,
      [
        [-54, 7.6, 8.2],
        [-49, 7.4, 8],
        [-47.8, 7.6, 8.3],
        [-47.6, 6.5, 7.1],
      ],
      0.17,
    );
    cord(welt, 0.14, [5, -78, 1], [5.3, -69, 0], [6.7, -55, 0]);
    return finish(-44);
  }
  function boot() {
    loft(sole, [
      [-88, 0, 0, 5],
      [-88, 5.6, 14, 5],
      [-86.5, 5.7, 14, 5],
      [-86, 0, 0, 5],
    ]);
    loft(
      leather,
      [
        [-86.5, 5.5, 13.9, 5],
        [-84, 5.6, 13.6, 5],
        [-82, 5.5, 12, 4],
        [-79, 5, 8, 1],
        [-76, 5.2, 6.6],
        [-74, 0, 0],
      ],
      0.2,
    );
    loft(welt, [
      [-86.7, 5.65, 14, 5],
      [-86.1, 5.65, 14, 5],
    ]);
    return finish(-78);
  }
  function arm(side: number) {
    loft(
      linen,
      [
        [-52, 4, 4, 4],
        [-47, 5, 5, 4],
        [-44, 6, 6, 3.6],
        [-41, 5.4, 6, 3],
        [-34, 7, 7, 2],
        [-31, 6, 6.4, 1],
        [-29, 7.3, 7.6],
        [-27, 6.2, 6.3],
        [-25, 7.4, 7.6],
        [-23, 6.8, 6.6],
        [-21, 7.8, 7.5],
        [-15, 7.8, 8],
        [0, 7.6, 8.5],
        [4, 6.5, 7],
        [7, 4, 4],
        [8, 0, 0],
      ],
      0.85,
      (p, a) => {
        p.y += Math.sin(a * 2 + p.y * 0.09) * 1.6 * Math.exp(-(((p.y + 26) / 14) ** 2));
      },
    );
    loft(seam, [
      [-52, 4.8, 5, 4],
      [-51.5, 4.9, 5, 4],
      [-46, 5.8, 5.7, 4],
    ]);
    loft(linen, [
      [-51.5, 4.9, 5.1, 4],
      [-46.5, 5.9, 5.8, 4],
    ]);
    oval(brass, [side * 5.2, -49, 4], [0.35, 0.7, 0.7]);
    oval(skin, [0, -55, 4], [2.7, 6.1, 4.2]);
    for (let i = 0; i < 4; i++) {
      const z = 1.2 + i * 1.85;
      oval(skin, [-side * 0.5, -60 + Math.abs(i - 2) * 0.55, z], [1.65, 3.4, 1], -side * 0.3);
      oval(flush, [side * 1.1, -58, z], [0.75, 1, 0.82]);
    }
    oval(skin, [-side * 1.6, -56, 7.6], [1.5, 3.7, 1.5], -side * 0.35);
    return finish();
  }
  function torso() {
    loft(
      wool,
      [
        [-6, 0, 0],
        [-6, 22, 15],
        [-4, 22, 15],
        [1, 19, 13],
        [9, 17.8, 12.4],
        [13, 18.5, 13],
        [15, 17.6, 12.6],
        [19, 17.5, 12.5],
        [33, 19.2, 13.3],
        [44, 20.8, 13.6],
        [52, 21.7, 12],
        [55, 20, 10],
        [59, 9, 8],
        [59, 0, 0],
      ],
      0.45,
    );
    loft(
      edging,
      [
        [-6, 22.3, 15.3],
        [-5, 22.3, 15.3],
      ],
      0.45,
    );
    cord(edging, 0.65, [1, -6, 15.1], [1, 1, 13.3], [1, 17, 12.6], [1, 40, 13.7], [1, 47, 13.4]);
    for (const [y, z] of [
      [0, 13.5],
      [17, 13],
      [23, 13.1],
      [29, 13.4],
      [35, 13.9],
      [41, 14],
    ]) {
      oval(brass, [-0.9, y, z], [0.86, 0.86, 0.38]);
    }
    loft(leather, [
      [5, 19.4, 13.5],
      [11, 18.9, 13.4],
    ]);
    cord(
      brass,
      0.46,
      [-3, 5.7, 13.7],
      [3, 5.7, 13.7],
      [3, 10.4, 13.7],
      [-3, 10.4, 13.7],
      [-3, 5.7, 13.7],
    );
    cord(brass, 0.29, [-3, 8, 13.8], [1, 8, 14]);
    for (const s of [-1, 1]) {
      // Flat shoulder straps with worn piping over the waistcoat.
      for (let i = -3; i <= 3; i++) {
        const x = s * (12 + i * 0.61);
        cord(
          Math.abs(i) === 3 ? welt : leather,
          0.54,
          [s * 16, 9, 4],
          [x, 23, 10.5 - i * 0.35],
          [x, 41, 11.7 - i * 0.35],
          [x, 49, 11.2 - i * 0.27],
          [x, 54, 9.6 - i * 0.27],
          [x, 57.8, 0],
          [x, 54, -11],
          [x, 47, -18],
        );
      }
      for (let i = 0; i < 10; i++) {
        const y = 25 + i * 1.5;
        const z = 10.36 + (y - 23) * 0.068;
        cord(seam, 0.095, [s * 13.2, y, z], [s * 13.2, y + 0.72, z + 0.05]);
      }
      cord(edging, 0.55, [s * 5, 0, 13.4], [s * 10, 1, 11.8], [s * 16, 3, 7.8]);
    }
    loft(skin, [
      [51, 7, 7],
      [65, 6, 6, 1],
      [72, 7, 7, 1],
    ]);
    loft(
      linen,
      [
        [49, 7, 8, 2],
        [56, 9, 8],
        [62, 7, 7.3],
      ],
      0.35,
    );
    loft(
      scarf,
      [
        [53, 12, 13],
        [54, 13, 13.5],
        [56, 11.8, 12],
        [57, 12, 12.4],
        [59, 10, 10.6],
        [61, 8, 8.6],
      ],
      0.42,
      (p, a) => {
        p.y += 1.8 * Math.sin(a) - 2 * Math.cos(a);
      },
    );
    oval(scarf, [0, 54, 13], [3.1, 2.8, 2.7], 0.25);
    cord(scarf, 1.8, [0, 54, 13], [2, 50, 13], [3, 44, 13.6]);
    cord(scarf, 1.4, [0, 54, 13], [-1, 51, 13], [-2, 47, 13.6]);
    return finish();
  }

  function head() {
    // Chin, jaw, cheekbones, temples and brow. Dimple the eye sockets behind
    // the eyelids and taper the cheeks toward the bridge of the nose.
    loft(
      skin,
      [
        [63.2, 0, 0, 6],
        [63.8, 3.4, 4, 5.5],
        [65, 5.1, 6.2, 3.5],
        [67.5, 6.5, 7.9, 1.9],
        [70, 7, 8.9, 1],
        [72, 7.6, 9.4, 0.6],
        [73.5, 7.6, 9.5, 0.5],
        [75, 7.5, 9.4, 0.5],
        [76, 7.6, 9.6, 0.5],
        [78, 7.9, 9.7, 0.4],
        [81, 7.8, 9.5],
        [84, 6.6, 8],
        [86, 4, 5],
        [86.8, 0, 0],
      ],
      0,
      (p, a) => {
        if (Math.cos(a) < 0) return;
        const x = Math.abs(p.x);
        p.z +=
          Math.exp(-(((x - 4) / 2.1) ** 2 + ((p.y - 72) / 1.5) ** 2)) * 0.75 -
          Math.exp(-(((x - 3) / 2.1) ** 2 + ((p.y - 74.8) / 1.25) ** 2)) * 1.1;
      },
    );
    loft(skin, [
      [70, 0, 0, 10],
      [70.2, 1.5, 1.35, 10.4],
      [70.9, 1.34, 1.75, 10.65],
      [71.7, 1, 1.47, 10.36],
      [75, 1, 0.85, 9.7],
      [76.7, 0, 0, 9.7],
    ]);
    for (const s of [-1, 1]) {
      oval(flush, [s * 1.15, 70.6, 10.5], [0.84, 0.65, 0.83]);
      oval(hair, [s * 0.97, 70.24, 11.15], [0.41, 0.18, 0.17]);
      oval(skin, [s * 7.37, 72.1, 0], [1.14, 2.95, 1.7], -s * 0.14);
      oval(flush, [s * 8.1, 72.1, 0.7], [0.47, 1.9, 0.94]);
      oval(ivory, [s * 3.05, 74.65, 8.52], [1.42, 0.48, 0.44]);
      oval(iris, [s * 2.94, 74.65, 8.93], [0.46, 0.47, 0.095]);
      oval(dark, [s * 2.94, 74.65, 9], [0.23, 0.27, 0.05]);
      oval(ivory, [s * 2.94 - 0.12, 74.82, 9.05], [0.08, 0.08, 0.025]);
      cord(hair, 0.12, [s * 1.72, 74.55, 8.85], [s * 3, 75.07, 8.98], [s * 4.4, 74.68, 8.56]);
      cord(flush, 0.16, [s * 1.83, 74.45, 8.83], [s * 3.1, 74.2, 8.94], [s * 4.35, 74.61, 8.61]);
      cord(hair, 0.39, [s * 1.33, 76, 10.01], [s * 3.3, 76.35, 9.55], [s * 5.55, 75.95, 7.8]);
      // Swept side locks continue into the beard below the cheekbones.
      for (let i = 0; i < 8; i++) {
        const x = s * (5.5 + i * 0.23);
        cord(
          i % 3 === 0 ? locks : hair,
          0.54,
          [x, 81, 4 - i * 0.6],
          [x + s * 0.65, 77, 5 - i * 0.5],
          [x + s * 0.45, 73, 4.7 - i * 0.35],
          [x - s * 0.5, 68 + i * 0.23, 5.9 - i * 0.28],
        );
      }
    }
    // Short beard follows the jaw. Leave the lower lip visible beneath the moustache.
    for (let i = -22; i <= 22; i++) {
      const t = i / 22,
        x = t * 6.45,
        z = 9.6 - 4.4 * t * t;
      const top = 66.9 + 4.5 * t * t + 0.19 * Math.sin(i * 5);
      const end = 62.2 + 4 * t * t + 0.35 * Math.cos(i * 3);
      cord(
        i % 5 === 0 ? locks : hair,
        0.46,
        [x, top, z],
        [x * 0.97, (top + end) / 2, z + 0.54],
        [x * 0.84, end, z - 0.22],
      );
    }
    oval(lip, [0, 67.48, 9.89], [2.36, 0.38, 0.31]);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++)
        cord(
          i === 2 ? locks : hair,
          0.32,
          [s * 0.13, 69.65 - i * 0.25, 10.27],
          [s * 1.7, 69.1 - i * 0.21, 10.24],
          [s * 3.45, 67.7 - i * 0.16, 9.24],
        );
    }
    for (let i = 0; i <= 28; i++) {
      const a = 1.48 + (i * (tau - 2.96)) / 28;
      const x = Math.sin(a),
        z = Math.cos(a);
      cord(
        i % 4 === 0 ? locks : hair,
        0.93,
        [7 * x, 81, 9 * z],
        [8 * x, 75, 10 * z],
        [8.2 * x + 0.38 * Math.sin(i), 68, 10.2 * z],
        [7 * x, 64 + 2 * Math.cos(i * 3), 9.7 * z],
      );
    }
    // A soft broad-brimmed felt hat. Its sides lift, front dips and crown dents.
    const curl = (p: T.Vector3, a: number) => {
      const r = Math.hypot(p.x, p.z) / 17;
      p.y += r * r * (3 * Math.sin(a) ** 2 - 1.35 * Math.cos(a) + 0.7 * Math.sin(3 * a));
      p.y -= Math.max(0, p.y - 86) * 0.33 * Math.exp(-((p.x / 3) ** 2));
    };
    loft(
      felt,
      [
        [79, 0, 0],
        [79, 10, 11],
        [78.7, 16, 17],
        [78.9, 17, 18],
        [79.4, 17, 18],
        [79.55, 16, 17],
        [79.6, 10, 11],
        [80, 9.6, 11],
        [84, 9, 10.6],
        [88, 8.5, 10],
        [89.4, 7.8, 9.4],
        [89.9, 6, 7.5],
        [90, 3, 4],
        [90, 0, 0],
      ],
      0.09,
      curl,
    );
    loft(
      leather,
      [
        [80, 9.81, 11.25],
        [82.5, 9.43, 11],
      ],
      0,
      curl,
    );
    oval(brass, [9.59, 82, 0], [0.28, 0.82, 0.85]);
    return finish(61);
  }
  function pack() {
    // Canvas knapsack with a folded flap, buckled lashings and an iron pot.
    loft(
      seam,
      [
        [0, 0, 0],
        [1, 14, 8],
        [4, 17, 9],
        [29, 17, 10],
        [37, 16, 9],
        [38, 0, 0],
      ],
      0.44,
    );
    loft(
      linen,
      [
        [21, 18, 10.6],
        [22, 18.3, 10.8],
        [35, 17.8, 10.6],
        [38, 16, 9],
        [39, 11, 7],
        [39, 0, 0],
      ],
      0.25,
    );
    for (const s of [-1, 1]) {
      for (let i = -2; i <= 2; i++) {
        const x = s * (8 + i * 0.74);
        cord(
          leather,
          0.49,
          [x, 4, 7.8],
          [x, 1, 0],
          [x, 4, -8.5],
          [x, 20, -9.5],
          [x, 23, -10.2],
          [x, 36, -10],
          [x, 39.5, -3],
          [x, 38, 7],
          [x, 31, 9],
        );
      }
      const x = s * 8;
      cord(
        brass,
        0.32,
        [x - 2, 17, -10.2],
        [x + 2, 17, -10.2],
        [x + 2, 20, -10.2],
        [x - 2, 20, -10.2],
        [x - 2, 17, -10.2],
      );
      cord(welt, 1, [s * 15, 6, 2], [s * 16, 59, 2]);
      oval(welt, [s * 16, 59, 2], [1, 0.18, 1]);
    }
    loft(
      iron,
      [
        [54, 1.2, 1],
        [54.5, 1.4, 1.1],
        [55, 2, 1.2],
        [57, 2, 1.4],
        [58, 1.6, 1.2],
      ],
      0,
      (p) => {
        p.x -= 16;
        p.z += 2;
      },
    );
    const blade = new T.Shape();
    blade.moveTo(-16, 54);
    blade.lineTo(-22, 52);
    blade.quadraticCurveTo(-23, 55, -22, 59);
    blade.lineTo(-16, 57);
    const edge = new T.ExtrudeGeometry(blade, {
      depth: 1,
      bevelSize: 0.12,
      bevelThickness: 0.12,
      bevelSegments: 2,
    }).translate(0, 0, 1.5);
    edge.setIndex(Array.from({ length: edge.attributes.position.count }, (_, i) => i));
    add(iron, edge);
    cord(iron, 1.1, [6, 53, 2], [16, 58, 2], [25, 54, 2]);
    cord(welt, 1, [0, 4, 6], [0, 49, 6]);
    oval(iron, [0, 49, 6], [4.1, 5.1, 0.6]);
    const bag = finish();
    loft(iron, [
      [0, 0, 0],
      [0.5, 7, 7],
      [3, 9, 9],
      [13, 10, 10],
      [13.5, 10.6, 10.6],
      [14, 10.4, 10.4],
      [14, 9.5, 9.5],
      [2, 7, 7],
      [2, 0, 0],
    ]);
    cord(iron, 0.43, [-10, 12, 0], [-9, 19, 0], [0, 24, 0], [9, 19, 0], [10, 12, 0]);
    const pot = finish();
    pot.scale.setScalar(1);
    pot.position.set(19, 3, -6);
    bag.add(pot);
    return bag;
  }
  return {
    thigh: () => joint(thigh),
    shin: () => joint(shin),
    boot: () => joint(boot),
    arm: (side: number) => joint(() => arm(side)),
    torso: () => joint(torso),
    head: () => joint(head),
    pack: () => joint(pack),
    setDistant,
  };
}
