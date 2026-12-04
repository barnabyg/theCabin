import { type PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from "three";
import { COLS, LAND_ROWS } from "./world";

/** Where the camera looks and from how far, in tiles and radians. */
export interface Framing {
  /** Orbit point, normally on the ground. Inspection can lift it to a raised surface. */
  x: number;
  y: number;
  z: number;
  /** Turn about the vertical axis. At 0 the camera stands south of its target, looking north. */
  yaw: number;
  /** Angle above the ground, from low and level to looking straight down. */
  pitch: number;
  /** Effective distance. Inside the inspection range the lens magnifies instead. */
  distance: number;
}

const home: Framing = {
  x: COLS / 2,
  y: 0,
  z: LAND_ROWS / 2 + 0.5,
  yaw: 0,
  pitch: 0.72,
  distance: 17,
};
export const rigLimits = {
  pitch: [0.2, 1.5],
  distance: [0.75, 55],
  x: [-25, COLS + 25],
  z: [-25, LAND_ROWS + 14],
} as const;
// Keep the camera above the ground and outside the inspected object even at low tilt.
const standOff = 4;
const keys = ["x", "y", "z", "yaw", "pitch", "distance"] as const;
const clamp = (value: number, [lo, hi]: readonly [number, number]) =>
  Math.min(hi, Math.max(lo, value));

// An RTS camera: input moves the goal at once and the view eases after it.
export class CameraRig {
  readonly goal: Framing = { ...home };
  readonly view: Framing = { ...home };
  // Wheel zoom pins the visible surface under the pointer, including raised objects.
  private pin?: { point: Vector3; screen: Vector2 };
  private readonly ray = new Raycaster();
  private readonly plane = new Plane(new Vector3(0, 1, 0));
  private readonly under = new Vector3();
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
    this.pin = undefined;
    Object.assign(this.goal, home);
  }
  /** Move the target across the ground, `forward` pointing away from the camera. */
  pan(right: number, forward: number) {
    this.pin = undefined;
    const { yaw } = this.goal;
    this.goal.x += right * Math.cos(yaw) - forward * Math.sin(yaw);
    this.goal.z += -right * Math.sin(yaw) - forward * Math.cos(yaw);
    this.clampGoal();
  }
  /** Move the target so the given ground point lies where `from` did. */
  drag(from: { x: number; z: number }, to: { x: number; z: number }) {
    this.pin = undefined;
    this.goal.x += from.x - to.x;
    this.goal.z += from.z - to.z;
    this.clampGoal();
  }
  turn(yaw: number, pitch: number) {
    this.pin = undefined;
    this.goal.yaw += yaw;
    this.goal.pitch += pitch;
    this.clampGoal();
  }
  zoom(factor: number, toward?: Vector3) {
    const distance = clamp(this.goal.distance * factor, rigLimits.distance);
    if (distance === this.goal.distance) return;
    this.goal.distance = distance;
    this.pin = undefined;
    if (toward) {
      // Lift the orbit for close inspection. At shallow tilt a ground-level orbit
      // can put the lens below a face or roof and lose the point under the cursor.
      this.goal.y = Math.max(
        0,
        toward.y - Math.max(0, distance - standOff) * Math.sin(this.goal.pitch),
      );
      const screen = toward.clone().project(this.camera);
      this.pin = { point: toward.clone(), screen: new Vector2(screen.x, screen.y) };
      // Compute the settled target now so repeated wheel events accumulate correctly.
      this.frame(this.goal);
      this.frame(this.view);
    }
  }
  get canZoomIn() {
    return this.goal.distance > rigLimits.distance[0];
  }
  get canZoomOut() {
    return this.goal.distance < rigLimits.distance[1];
  }
  lookAt(x: number, z: number) {
    this.pin = undefined;
    this.goal.y = 0;
    this.goal.x = x;
    this.goal.z = z;
    this.clampGoal();
  }
  /** Ease the view toward the goal. Returns whether it is still moving. */
  step(dt: number) {
    // Resizing or folding the panels during a wheel gesture changes the projection.
    // Keep the destination on the same ray as the easing view.
    if (this.pin) this.frame(this.goal);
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
    if (!moving) this.pin = undefined;
    return moving;
  }
  /** Jump the view to the goal. */
  settle() {
    this.pin = undefined;
    Object.assign(this.view, this.goal);
    this.place();
  }
  place() {
    this.frame(this.view);
  }
  private frame(framing: Framing) {
    const { x, y, z, yaw, pitch } = framing;
    const distance = Math.max(standOff, framing.distance);
    const zoom = distance / framing.distance;
    if (this.camera.zoom !== zoom) {
      this.camera.zoom = zoom;
      this.camera.updateProjectionMatrix();
    }
    const flat = Math.cos(pitch) * distance;
    this.camera.position.set(
      x + Math.sin(yaw) * flat,
      y + Math.sin(pitch) * distance,
      z + Math.cos(yaw) * flat,
    );
    this.camera.lookAt(x, y, z);
    this.camera.updateMatrixWorld();
    if (!this.pin) return;
    // Reproject on every easing step. A simple distance ratio drifts when the lens
    // changes, especially at shallow angles or with the side panels open.
    const { point, screen } = this.pin;
    this.ray.setFromCamera(screen, this.camera);
    this.plane.constant = -point.y;
    if (!this.ray.ray.intersectPlane(this.plane, this.under)) return;
    framing.x = clamp(x + point.x - this.under.x, rigLimits.x);
    framing.z = clamp(z + point.z - this.under.z, rigLimits.z);
    this.camera.position.x += framing.x - x;
    this.camera.position.z += framing.z - z;
    this.camera.updateMatrixWorld();
  }
}
