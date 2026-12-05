import * as THREE from "three";

// One bounded batch of soft soil impressions. The broad scuff outlasts the
// heel and toe, so overlapping journeys gradually darken a well-used path.
export function startTracks(scene: THREE.Scene, invalidate: () => void) {
  const limit = 384;
  const geometry = new THREE.PlaneGeometry(0.32, 0.32);
  const age = new THREE.InstancedBufferAttribute(new Float32Array(limit), 1);
  geometry.setAttribute("age", age);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float age;
      varying float seconds;
      varying vec2 p;
      void main(){
        seconds=age;
        p=(uv*2.-1.)*vec2(1.,-1.);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying float seconds;
      varying vec2 p;
      void main(){
        float toe=length((p-vec2(0.,.075))/vec2(.13,.18));
        float heel=length((p+vec2(0.,.17))/vec2(.10,.10));
        float sole=1.-smoothstep(.68,1.12,min(toe,heel));
        float wear=1.-smoothstep(.08,1.,length(p*vec2(1.,.83)));
        float alpha=.52*sole*(1.-smoothstep(3.,24.,seconds))
                   +.105*wear*(1.-smoothstep(30.,180.,seconds));
        gl_FragColor=vec4(.012,.006,.002,alpha);
        #include <colorspace_fragment>
      }`,
  });
  const marks = new THREE.InstancedMesh(geometry, material, limit);
  marks.count = 0;
  marks.frustumCulled = false;
  marks.raycast = () => {};
  scene.add(marks);
  const stamps: { x: number; z: number; angle: number; time: number }[] = [];
  const transform = new THREE.Object3D();
  let previous: { x: number; z: number } | undefined;
  let side = 1,
    remaining = 0.12,
    timer: number | undefined;
  function update(x: number, z: number, now: number) {
    let changed = false;
    const from = previous;
    previous = { x, z };
    if (from) {
      const dx = x - from.x,
        dz = z - from.z,
        d = Math.hypot(dx, dz);
      const angle = Math.atan2(dx, dz);
      for (; remaining <= d; remaining += 0.21) {
        const offset = side * 0.042;
        changed = true;
        stamps.push({
          x: from.x + (dx * remaining + dz * offset) / d,
          z: from.z + (dz * remaining - dx * offset) / d,
          angle: angle + side * 0.09,
          time: now,
        });
        side = -side;
      }
      remaining -= d;
    }
    while (stamps.length > limit || (stamps.length && now - stamps[0].time >= 180000))
      stamps.shift();
    if (!changed && marks.count === stamps.length && timer !== undefined) return;
    marks.count = stamps.length;
    if (!marks.count) return;
    for (const [i, s] of stamps.entries()) {
      transform.position.set(s.x, 0.003, s.z);
      transform.rotation.set(-Math.PI / 2, s.angle, 0, "YXZ");
      transform.updateMatrix();
      marks.setMatrixAt(i, transform.matrix);
      age.setX(i, (now - s.time) / 1000);
    }
    marks.instanceMatrix.needsUpdate = age.needsUpdate = true;
    // Fade even when the camera rests, without keeping the render loop running.
    if (timer === undefined)
      timer = window.setTimeout(() => {
        timer = undefined;
        invalidate();
      }, 1000);
  }
  return { update, look: () => ({ tracks: marks.count, oldest: marks.count ? age.getX(0) : 0 }) };
}
