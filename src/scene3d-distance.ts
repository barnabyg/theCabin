import * as THREE from "three";

// Distances are in tiles at the ordinary lens setting. Optical inspection
// magnifies a stationary camera, so its zoom extends the detailed range too.
export class DistanceDetail {
  range = 12;
  private readonly entries = new Set<{
    centre: THREE.Vector3;
    level: number;
    threeLevels: boolean;
    change: (level: number) => void;
  }>();
  private readonly batches = new Set<() => void>();
  track(centre: THREE.Vector3, change: (far: boolean) => void) {
    return this.trackLevels(centre, false, (level) => change(level > 0));
  }
  trackLevels(centre: THREE.Vector3, threeLevels: boolean, change: (level: number) => void) {
    const entry = { centre, change, threeLevels, level: 0 };
    this.entries.add(entry);
    return () => this.entries.delete(entry);
  }
  update(camera: THREE.PerspectiveCamera) {
    let changed = false;
    for (const entry of this.entries) {
      // Leave a dead band so tiny camera movements cannot flip the model back and forth.
      const distance = entry.centre.distanceTo(camera.position) / (this.range * camera.zoom);
      const level =
        entry.threeLevels && distance > (entry.level === 2 ? 2.25 : 2.5)
          ? 2
          : distance > (entry.level ? 0.9 : 1)
            ? 1
            : 0;
      if (level === entry.level) continue;
      entry.level = level;
      entry.change(level);
      changed = true;
    }
    for (const flush of this.batches) flush();
    this.batches.clear();
    return changed;
  }

  // Static scenery keeps one draw per occupied level. Repack only batches whose
  // membership changed, preserving each placement's transform and colour.
  split(
    parent: THREE.Object3D,
    near: THREE.InstancedMesh,
    geometry: THREE.BufferGeometry,
    material: THREE.Material | THREE.Material[],
    outer?: THREE.BufferGeometry,
  ) {
    const levels = [near];
    for (const shape of outer ? [geometry, outer] : [geometry]) {
      const far = new THREE.InstancedMesh(shape, material, near.count);
      far.castShadow = near.castShadow;
      far.receiveShadow = near.receiveShadow;
      far.name = near.name;
      far.count = 0;
      parent.add(far);
      levels.push(far);
    }
    const items = Array.from({ length: near.count }, (_, i) => {
      const matrix = new THREE.Matrix4(),
        colour = new THREE.Color();
      near.getMatrixAt(i, matrix);
      near.getColorAt(i, colour);
      const item = { matrix, colour, target: near };
      this.trackLevels(new THREE.Vector3().setFromMatrixPosition(matrix), !!outer, (level) => {
        item.target = levels[level];
        this.batches.add(repack);
      });
      return item;
    });
    function repack() {
      for (const mesh of levels) mesh.count = 0;
      for (const { matrix, colour, target } of items) {
        target.setMatrixAt(target.count, matrix);
        target.setColorAt(target.count++, colour);
      }
      for (const mesh of levels) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.computeBoundingSphere();
      }
    }
  }
}
