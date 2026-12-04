import * as THREE from "three";

// Distances are in tiles at the ordinary lens setting. Optical inspection
// magnifies a stationary camera, so its zoom extends the detailed range too.
export class DistanceDetail {
  range = 12;
  private readonly entries = new Set<{
    centre: THREE.Vector3;
    far: boolean;
    change: (far: boolean) => void;
  }>();
  private readonly batches = new Set<() => void>();
  track(centre: THREE.Vector3, change: (far: boolean) => void) {
    const entry = { centre, change, far: false };
    this.entries.add(entry);
    return () => this.entries.delete(entry);
  }
  update(camera: THREE.PerspectiveCamera) {
    let changed = false;
    for (const entry of this.entries) {
      // Leave a dead band so tiny camera movements cannot flip the model back and forth.
      const threshold = this.range * camera.zoom * (entry.far ? 0.9 : 1);
      const far = entry.centre.distanceToSquared(camera.position) > threshold * threshold;
      if (far === entry.far) continue;
      entry.far = far;
      entry.change(far);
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
  ) {
    const far = new THREE.InstancedMesh(geometry, material, near.count);
    far.castShadow = near.castShadow;
    far.receiveShadow = near.receiveShadow;
    far.name = near.name;
    far.count = 0;
    parent.add(far);
    const items = Array.from({ length: near.count }, (_, i) => {
      const matrix = new THREE.Matrix4(),
        colour = new THREE.Color();
      near.getMatrixAt(i, matrix);
      near.getColorAt(i, colour);
      const item = { matrix, colour, target: near };
      this.track(new THREE.Vector3().setFromMatrixPosition(matrix), (distant) => {
        item.target = distant ? far : near;
        this.batches.add(repack);
      });
      return item;
    });
    function repack() {
      near.count = far.count = 0;
      for (const { matrix, colour, target } of items) {
        target.setMatrixAt(target.count, matrix);
        target.setColorAt(target.count++, colour);
      }
      for (const mesh of [near, far]) {
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.computeBoundingSphere();
      }
    }
  }
}
