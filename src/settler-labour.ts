import * as THREE from "three";
import type { Mesh, Vertex } from "./mesh";
import { vessel } from "./scene3d-garden";

export type ToolPose = "chop" | "split" | "dig" | "mine" | "build" | "garden" | "water";
// Tile units. The grip is the origin, the shaft extends down -Y.
// Length, torso lean, arm and shaft angles at contact, backswing.
const strokes: Record<ToolPose, number[]> = {
  chop: [0.25, 0.23, 1.43, 0.96, 1.33],
  split: [0.25, 0.47, 1.15, 0.46, 1.58],
  mine: [0.25, 0.45, 1.18, 0.47, 1.46],
  build: [0.16, 0.37, 1.24, 0.49, 0.93],
  dig: [0.35, 0.49, 1.06, 0.27, 0.36],
  garden: [0.29, 0.74, 1.03, 0.39, 0.43],
  water: [0, 0.32, 1.22, 0, 0.24],
};

function implementHead(m: Mesh, kind: ToolPose, length: number) {
  if (kind === "water") {
    m.place = ([x, y, z]) => [-z, y, x];
    vessel(m, 0, 0, -0.17, 1, true);
    return;
  }
  const iron = 0x515651;
  m.round(0x94643d, 0, 0, -length, 0.008, 0.006, length + 0.044, 10);
  m.round(0xc39760, 0, 0, -0.037, 0.007, 0.007, 0.075, 10);
  m.round(iron, 0, 0, -length - 0.012, 0.012, 0.01, 0.04, 10);
  if (kind === "build") {
    m.box(0x725030, -0.024, -0.049, -length - 0.021, 0.048, 0.098, 0.042);
    for (const z of [-0.05, 0.046])
      m.box(0xbd9466, -0.022, z, -length - 0.019, 0.044, 0.004, 0.038);
    return;
  }
  // Loft a closed iron head from the socket to a lighter worn edge.
  const blade = (dy: number, dz: number, width: number, depth: number) => {
    const ring = (y: number, z: number, w: number, d: number): Vertex[] => [
      [-w, y - d, z],
      [-w, y + d, z],
      [w, y + d, z],
      [w, y - d, z],
    ];
    const a = ring(-length, 0, 0.011, 0.015),
      b = ring(-length + dy, dz, width, depth);
    m.face(iron, a);
    m.face(0xb4b7af, b);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      m.face(i === 1 ? 0x747977 : iron, [a[i], a[j], b[j], b[i]]);
    }
  };
  if (kind === "mine") {
    blade(-0.025, -0.075, 0.003, 0.003);
    blade(-0.018, 0.059, 0.014, 0.003);
  } else if (kind === "dig" || kind === "garden") {
    m.box(iron, -0.028, -0.006, -length - 0.064, 0.056, 0.009, 0.062);
    m.box(0x969b91, -0.028, -0.006, -length - 0.068, 0.056, 0.009, 0.004);
  } else {
    blade(-0.008, -0.055, 0.002, 0.032);
    m.box(iron, -0.012, 0, -length - 0.016, 0.024, 0.023, 0.032);
  }
}

export function labourTools(
  part: (build: (m: Mesh) => void) => THREE.Mesh,
  torso: THREE.Group,
  arms: THREE.Group[],
) {
  const tools = new Map<string, { mesh: THREE.Mesh; stroke: number[] }>();
  for (const kind of Object.keys(strokes) as ToolPose[]) {
    const stroke = strokes[kind];
    const mesh = part((m) => implementHead(m, kind, stroke[0]));
    mesh.name = `${kind} tool`;
    mesh.visible = false;
    torso.add(mesh);
    tools.set(kind, { mesh, stroke });
  }
  const palm = new THREE.Vector3();
  return (pose: string, t: number, head: THREE.Object3D) => {
    const active = tools.get(pose);
    for (const tool of tools.values()) tool.mesh.visible = tool === active;
    if (!active) return;
    const [, lean, reach, angle, arc] = active.stroke;
    const phase = (t * (pose === "water" ? 1 : 2)) % 1;
    const rise = (1 - Math.cos(Math.PI * (phase < 0.66 ? phase / 0.66 : (1 - phase) / 0.34))) / 2;
    torso.rotation.x = lean * (1 - 0.68 * rise);
    head.rotation.x = 0.31 - torso.rotation.x * 0.5;
    const arm = -reach - torso.rotation.x - arc * rise;
    arms[1].rotation.set(arm, 0, -0.32);
    arms[0].rotation.set(arm, 0, 0.32);
    // Follow the palm independently of shaft pitch so the wrist can turn at impact.
    active.mesh.position
      .copy(palm.set(0, -0.19, 0.018).applyQuaternion(arms[1].quaternion))
      .add(arms[1].position);
    active.mesh.rotation.x =
      (pose === "water" ? 0.96 * (1 - rise) : -angle - arc * rise) - torso.rotation.x;
  };
}
