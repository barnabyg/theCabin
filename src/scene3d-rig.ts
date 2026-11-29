import type { PerspectiveCamera } from "three";
import { COLS, LAND_ROWS } from "./world";

/** Where the camera looks and from how far, in tiles and radians. */
export interface Framing {
  /** The ground point the camera looks at. */
  x: number;
  z: number;
  /** Turn about the vertical axis. At 0 the camera stands south of its target, looking north. */
  yaw: number;
  /** Angle above the ground, from low and level to looking straight down. */
  pitch: number;
  distance: number;
}

const home: Framing = { x: COLS / 2, z: LAND_ROWS / 2 + 0.5, yaw: 0, pitch: 0.72, distance: 17 };
export const rigLimits = {
  pitch: [0.2, 1.5],
  distance: [3, 55],
  x: [-25, COLS + 25],
  z: [-25, LAND_ROWS + 14],
} as const;
const keys = ["x", "z", "yaw", "pitch", "distance"] as const;
const clamp = (value: number, [lo, hi]: readonly [number, number]) =>
  Math.min(hi, Math.max(lo, value));

// An RTS camera: input moves the goal at once and the view eases after it.
export class CameraRig {
  readonly goal: Framing = { ...home };
  readonly view: Framing = { ...home };
  constructor(readonly camera: PerspectiveCamera) {
    this.place();
  }
  private clampGoal() {
    const goal = this.goal;
    goal.pitch = clamp(goal.pitch, rigLimits.pitch);
    goal.distance = clamp(goal.distance, rigLimits.distance);
    goal.x = clamp(goal.x, rigLimits.x);
    goal.z = clamp(goal.z, rigLimits.z);
  }
  reset() {
    Object.assign(this.goal, home);
  }
  /** Move the target across the ground, `forward` pointing away from the camera. */
  pan(right: number, forward: number) {
    const { yaw } = this.goal;
    this.goal.x += right * Math.cos(yaw) - forward * Math.sin(yaw);
    this.goal.z += -right * Math.sin(yaw) - forward * Math.cos(yaw);
    this.clampGoal();
  }
  /** Move the target so the given ground point lies where `from` did. */
  drag(from: { x: number; z: number }, to: { x: number; z: number }) {
    this.goal.x += from.x - to.x;
    this.goal.z += from.z - to.z;
    this.clampGoal();
  }
  turn(yaw: number, pitch: number) {
    this.goal.yaw += yaw;
    this.goal.pitch += pitch;
    this.clampGoal();
  }
  /** Scale the distance, keeping `toward` (a ground point) steady when given. */
  zoom(factor: number, toward?: { x: number; z: number }) {
    const goal = this.goal;
    const before = goal.distance;
    goal.distance = clamp(before * factor, rigLimits.distance);
    if (toward) {
      const t = 1 - goal.distance / before;
      goal.x += (toward.x - goal.x) * t;
      goal.z += (toward.z - goal.z) * t;
    }
    this.clampGoal();
  }
  get canZoomIn() {
    return this.goal.distance > rigLimits.distance[0];
  }
  get canZoomOut() {
    return this.goal.distance < rigLimits.distance[1];
  }
  lookAt(x: number, z: number) {
    this.goal.x = x;
    this.goal.z = z;
    this.clampGoal();
  }
  /** Ease the view toward the goal. Returns whether it is still moving. */
  step(dt: number) {
    const ease = 1 - Math.exp(-dt * 10);
    let moving = false;
    for (const key of keys) {
      const gap = this.goal[key] - this.view[key];
      if (Math.abs(gap) < 1e-4) this.view[key] = this.goal[key];
      else {
        this.view[key] += gap * ease;
        moving = true;
      }
    }
    this.place();
    return moving;
  }
  /** Jump the view to the goal. */
  settle() {
    Object.assign(this.view, this.goal);
    this.place();
  }
  place() {
    const { x, z, yaw, pitch, distance } = this.view;
    const flat = Math.cos(pitch) * distance;
    this.camera.position.set(
      x + Math.sin(yaw) * flat,
      Math.sin(pitch) * distance,
      z + Math.cos(yaw) * flat,
    );
    this.camera.lookAt(x, 0, z);
    this.camera.updateMatrixWorld();
  }
}
