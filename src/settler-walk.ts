import * as THREE from "three";
import { cm, type settlerParts } from "./settler";

// Distances are in tiles. At each half-cycle one boot travels backwards at
// ground speed while the other clears the ground and swings past it.
const thigh = 44 * cm,
  shin = 34 * cm,
  heel = 10 * cm,
  strideLength = 0.42;
export const hipHeight = thigh + shin + heel;

export function walkingLegs(parts: ReturnType<typeof settlerParts>, body: THREE.Group) {
  const legs = [-1, 1].map((side) => {
    const hip = parts.thigh(),
      knee = parts.shin(),
      ankle = parts.boot();
    // Mount the rotating joints outside the switchable artwork groups.
    const upper = new THREE.Group(),
      lower = new THREE.Group();
    upper.position.set(side * 0.033, hipHeight, 0);
    lower.position.y = -thigh;
    ankle.position.y = -shin;
    ankle.name = side < 0 ? "left boot" : "right boot";
    body.add(upper);
    upper.add(hip, lower);
    lower.add(knee, ankle);
    return { upper, lower, ankle };
  });
  let phase = 0;
  return (distance: number, weight: number, bend: number) => {
    phase = (phase + distance / strideLength) % 1;
    if (!weight) phase = 0;
    const reach = strideLength * 0.25 * weight;
    // Lower the pelvis at double support so both ankles remain reachable.
    const spread = reach * (1 - 2 * ((phase * 2) % 1));
    body.position.y =
      Math.sqrt((thigh + shin) ** 2 - spread ** 2) - (thigh + shin) - 0.002 - bend * 0.145;
    legs.forEach(({ upper, lower, ankle }, i) => {
      const cycle = (phase + i / 2) % 1;
      const swing = cycle >= 0.5;
      const t = (cycle * 2) % 1;
      const z = reach * (swing ? -Math.cos(Math.PI * t) : 1 - 2 * t);
      const lift = swing ? 0.043 * weight * Math.sin(Math.PI * t) ** 2 : 0;
      const drop = hipHeight + body.position.y - heel - lift;
      const length = Math.hypot(drop, z);
      // Solve the sagittal two-link chain with the knee pointing forward.
      const hip =
        -Math.atan2(z, drop) -
        Math.acos(Math.min(1, (thigh ** 2 + length ** 2 - shin ** 2) / (2 * thigh * length)));
      const knee = Math.acos(
        THREE.MathUtils.clamp((length ** 2 - thigh ** 2 - shin ** 2) / (2 * thigh * shin), -1, 1),
      );
      upper.rotation.x = hip;
      lower.rotation.x = knee;
      ankle.rotation.x = -hip - knee;
    });
    return Math.cos(2 * Math.PI * phase) * weight;
  };
}
