import * as T from "three";
import { Mesh, type Vertex } from "./mesh";
import { geometryOf, seeded, solid } from "./scene3d-common";

type Pose = "rail" | "ground" | "arms";
type Part = "body" | "tail" | "leg" | "ear";
function coatColor(kind: Part, paw: boolean, along: number, flank: number) {
  if (kind === "ear") return 0x53372a;
  if (kind === "leg") return paw ? 0x49322b : 0xac5729;
  if (kind === "tail" && along > 0.311 + 0.009 * flank) return 0xffe4b5;
  if (kind === "body" && flank > 0.84) return 0xdca466;
  return flank < 0.28 ? 0x683619 : flank < 0.55 ? 0x92441e : 0xc16b32;
}

// Cross sections in tiles, from muzzle to brush. Each section gives lateral offset,
// distance along the hide, half-width and loft. Legs fan away from the shoulders
// and haunches independently so there is daylight between the paws and tail.
type Section = [number, number, number, number];
const body: Section[] = [
  [0, 0, 0.008, 0.004],
  [0, 0.025, 0.033, 0.011],
  [0, 0.05, 0.03, 0.008],
  [0, 0.078, 0.059, 0.014],
  [0.002, 0.128, 0.048, 0.011],
  [-0.002, 0.184, 0.068, 0.015],
  [0, 0.218, 0.053, 0.012],
  [0, 0.228, 0.012, 0.005],
];
const brush: Section[] = [
  [0, 0.207, 0.014, 0.008],
  [0.004, 0.24, 0.024, 0.016],
  [0.016, 0.28, 0.032, 0.022],
  [0.019, 0.315, 0.025, 0.017],
  [0.011, 0.351, 0.011, 0.008],
  [0.003, 0.365, 0.001, 0.001],
];

function drape(pose: Pose, x: number, t: number, h: number): Vertex {
  const ripple = 0.004 * Math.sin(84 * x + 20 * t);
  if (pose === "ground") return [x, 0.016 + h + ripple, t - 0.18];
  if (pose === "rail") return [x, 0.407 - t, 0.026 + h + ripple + 0.045 * t];
  // Fold across the forearms. Keep the brush outside the coat and above the ground.
  const bend = t - 0.135;
  return [
    x,
    0.136 - Math.hypot(bend, 0.025) + h * 0.35,
    0.16 + (0.044 + h + ripple) * Math.tanh(bend * 35),
  ];
}

function coat(pose: Pose, close: boolean) {
  const mesh = new Mesh(),
    random = seeded(170);
  function strip(kind: Part, sections: Section[]) {
    const sides = close ? 16 : 8;
    for (let row = 1; row < sections.length; row++) {
      const a = sections[row - 1],
        b = sections[row];
      const steps = close ? Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.009) : 1;
      function point(t: number, angle: number, lift = 0): Vertex {
        const mix = (i: number) => a[i] + (b[i] - a[i]) * t;
        return drape(
          pose,
          mix(0) + (mix(2) + lift) * Math.cos(angle),
          mix(1),
          (mix(3) + lift) * Math.sin(angle),
        );
      }
      for (let j = 0; j < steps; j++)
        for (let i = 0; i < sides; i++) {
          const t = j / steps,
            next = (j + 1) / steps,
            u = (i * 2 * Math.PI) / sides,
            v = ((i + 1) * 2 * Math.PI) / sides;
          const along = a[1] + ((b[1] - a[1]) * (t + next)) / 2;
          const flank = Math.abs(Math.cos((u + v) / 2)) + 0.16 * (random() - 0.5);
          const color = coatColor(kind, row >= sections.length - 2, along, flank);
          mesh.face(color, [point(t, u), point(next, u), point(next, v), point(t, v)]);
          if (!close) continue;
          // Short wool and longer, lighter guard hairs follow each limb's own centreline.
          for (let strand = 0; strand < 5; strand++) {
            const guard = strand >= 2;
            const root = t + random() / steps,
              angle = u + random() * (v - u);
            const end = Math.min(1, root + ((0.5 + random()) * (guard ? 1.8 : 0.9)) / steps);
            const width = guard ? 0.018 : 0.046;
            const tint = new T.Color(color)
              .multiplyScalar((guard ? 1.26 : 0.78) * (0.75 + random() * 0.55))
              .getHex();
            mesh.face(tint, [
              point(root, angle - width, 0.0004),
              point(root, angle + width, 0.0004),
              point(end, angle + 0.22 * (random() - 0.5), guard ? 0.003 : 0.0015),
            ]);
          }
        }
    }
  }
  strip("body", body);
  strip("tail", brush);
  for (const side of [-1, 1]) {
    strip("ear", [
      [side * 0.018, 0.033, 0.012, 0.009],
      [side * 0.037, 0.057, 0.002, 0.002],
    ]);
    for (const back of [false, true]) {
      const t = (back ? 0.184 : 0.074) + side * 0.006;
      strip("leg", [
        [side * 0.029, t, 0.024, 0.009],
        [side * 0.077, t + 0.009, 0.017, 0.007],
        [side * 0.105, t + (back ? 0.048 : -0.02), 0.011, 0.005],
        [side * 0.116, t + (back ? 0.057 : -0.026), 0.012, 0.006],
        [side * 0.122, t + (back ? 0.065 : -0.033), 0.002, 0.002],
      ]);
    }
  }
  return solid(geometryOf([mesh]));
}

/** A disposable copy for the pack and ground inventory pictures. */
export function groundHidePicture() {
  return coat("ground", true).geometry;
}

// Three reusable pairs of geometries, independent of the number of dropped hides.
// The distant silhouette keeps its markings without subpixel guard hairs.
const patterns = new Map<Pose, T.LOD>();
export function pelt(pose: Pose) {
  let pattern = patterns.get(pose);
  if (!pattern) {
    pattern = new T.LOD();
    pattern.name = "Russet pelt";
    pattern.userData.pelt = pose;
    pattern.addLevel(coat(pose, true), 0);
    pattern.addLevel(coat(pose, false), 7, 0.12);
    patterns.set(pose, pattern);
  }
  return pattern.clone();
}

export function carriedPelts() {
  const hide = new T.Group();
  const second = pelt("arms");
  second.position.set(0.027, 0.015, 0.018);
  second.rotation.y = -0.1;
  hide.add(pelt("arms"), second);
  hide.traverse((node) => {
    node.userData.settler = true;
  });
  return hide;
}

/** A pegged drying rail on the south-west edge, clear of the pantry and its door. */
export function traplineRack(x: number, z: number) {
  const rack = new T.Group(),
    wood = new Mesh();
  rack.position.set(x + 0.25, 0, z + 0.9);
  for (const side of [-1, 1]) {
    const post = side * 0.18;
    wood.round(0x755036, post, 0, -0.015, 0.021, 0.015, 0.445, 9);
    wood.round(0xc59960, post, 0, 0.43, 0.015, 0.014, 0.003, 9);
    for (let i = 0; i < 7; i++) {
      const a = (2 * Math.PI * i) / 7;
      wood.face(i % 2 ? 0x593923 : 0x99704c, [
        [post + 0.022 * Math.cos(a), 0.002, 0.022 * Math.sin(a)],
        [post + 0.022 * Math.cos(a + 0.18), 0.002, 0.022 * Math.sin(a + 0.18)],
        [post + 0.018 * Math.cos(a + 0.12), 0.34, 0.018 * Math.sin(a + 0.12)],
      ]);
    }
    wood.box(0x432b1a, post - 0.006, 0.018, 0.393, 0.012, 0.03, 0.012);
  }
  wood.box(0x936438, -0.215, 0.006, 0.389, 0.43, 0.024, 0.025);
  wood.box(0xb28450, -0.215, 0.006, 0.413, 0.43, 0.024, 0.003);
  wood.box(0x4f3526, -0.006, 0.021, 0.397, 0.012, 0.031, 0.008);

  const random = seeded(43);
  for (let i = 0; i < 38; i++) {
    const x = random() * 0.34 - 0.2,
      y = 0.391 + 0.018 * random();
    wood.face(i % 3 ? 0x684628 : 0xbd9056, [
      [x, y, 0.0301],
      [x + 0.025, y + 0.0015, 0.0301],
      [x + 0.051 + random() * 0.02, y - 0.001, 0.0301],
    ]);
  }
  // Short ties hold the front paws up while the brush hangs free.
  const hide = new T.Group(),
    ties = new Mesh();
  for (const side of [-1, 1]) {
    const x = side * 0.116;
    ties.box(0xdbc095, x - 0.0015, 0.029, 0.363 - side * 0.006, 0.003, 0.005, 0.044 + side * 0.006);
    ties.box(0xc4995d, x - 0.003, 0.004, 0.388, 0.006, 0.03, 0.03);
  }
  hide.add(pelt("rail"), solid(geometryOf([ties])));

  rack.add(solid(geometryOf([wood])), hide);
  return { rack, hide };
}
