import * as T from "three";
import { seeded } from "./scene3d-common";

/** A hide folded over a pegged rail. The narrowing outline separates feet, waist and tail. */
export function previewTrapline(atlas: T.Texture) {
  const rack = new T.Group();
  rack.position.set(8.22, 0, 6.23);
  const wood = new T.MeshStandardMaterial({
    map: atlas,
    bumpMap: atlas,
    bumpScale: 0.005,
    roughness: 0.94,
  });
  const peg = new T.MeshStandardMaterial({ color: 0x39261b });
  for (const side of [-1, 1]) {
    const post = new T.Mesh(new T.CylinderGeometry(0.017, 0.026, 0.52, 12), wood);
    post.position.set(side * 0.19, 0.26, 0);
    const pin = new T.Mesh(new T.CylinderGeometry(0.009, 0.009, 0.075, 9), peg);
    pin.rotation.x = Math.PI / 2;
    pin.position.set(side * 0.19, 0.47, 0);
    rack.add(post, pin);
  }
  const beam = new T.Mesh(new T.CylinderGeometry(0.019, 0.023, 0.48, 14), wood);
  beam.rotation.z = Math.PI / 2;
  beam.position.y = 0.47;
  rack.add(beam);
  for (const part of rack.children) {
    if (!(part instanceof T.Mesh) || part.material !== wood) continue;
    const uv = part.geometry.getAttribute("uv");
    for (let i = 0; i < uv.count; i++)
      uv.setXY(i, 0.02 + 0.42 * uv.getY(i), 0.57 + 0.12 * uv.getX(i));
  }

  const coat = new T.MeshStandardMaterial({
    map: atlas,
    bumpMap: atlas,
    bumpScale: 0.003,
    side: T.DoubleSide,
    vertexColors: true,
    roughness: 1,
  });
  const hide = new T.Group();
  hide.name = "Collectible trapline pelt";
  rack.add(hide);
  const random = seeded(158);
  // Cross-sections run from the tucked neck behind the rail to the pale tail tip.
  const profile = [
    [0, 0.023],
    [0.06, 0.075],
    [0.14, 0.108],
    [0.2, 0.167],
    [0.25, 0.095],
    [0.39, 0.103],
    [0.53, 0.12],
    [0.64, 0.166],
    [0.72, 0.145],
    [0.74, 0.038],
    [0.82, 0.047],
    [0.94, 0.032],
    [1, 0.001],
  ];
  function point(u: number, t: number) {
    const i = Math.max(
      1,
      profile.findIndex(([s]) => s >= t),
    );
    const [a, w] = profile[i - 1],
      [b, v] = profile[i];
    const width = T.MathUtils.lerp(w, v, (t - a) / (b - a));
    const x = u * width + 0.016 * Math.sin(12 * t) * Math.max(0, t - 0.65);
    const fold = (t - 0.28) * 0.74;
    const paw = Math.exp(-(((t - 0.69) / 0.056) ** 2)) * Math.abs(u) ** 4;
    const y = 0.524 - Math.sqrt(fold * fold + 0.00064) - 0.012 * u * u - 0.072 * paw;
    const z =
      0.036 * Math.tanh(fold * 42) +
      Math.max(0, fold) * 0.1 +
      0.009 * Math.sin(11 * u + 3 * t) * Math.min(1, Math.abs(fold) * 16);
    return new T.Vector3(x, y, z);
  }
  const vertices = [],
    uv = [],
    indices = [],
    colors = [];
  const strands = [],
    tips = [];
  const rows = 100,
    cols = 48;
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= cols; i++) {
      const u = (2 * i) / cols - 1,
        t = j / rows,
        p = point(u, t);
      vertices.push(...p.toArray());
      uv.push(0.75 + 1.32 * p.x, 0.489 - 0.478 * t);
      const pale = t > 0.9 + 0.014 * Math.cos(13 * u);
      colors.push(...(pale ? [2.5, 4, 6] : [1, 1, 1]));
      const k = j * (cols + 1) + i;
      if (i && j) indices.push(k - cols - 2, k - cols - 1, k, k - cols - 2, k, k - 1);
      if (j < rows && random() < 0.52) {
        const q = point(u, Math.min(1, t + 0.018 + random() * 0.025));
        p.z += 0.002;
        q.z += 0.005;
        q.x += 0.006 * u + (random() - 0.5) * 0.005;
        strands.push(...p.toArray(), ...q.toArray());
        const c = new T.Color(
          pale ? 0xffe3b4 : Math.abs(u) < 0.28 ? 0x57290f : 0xb66731,
        ).multiplyScalar(0.55 + random());
        tips.push(...c.toArray(), ...c.multiplyScalar(1.25).toArray());
      }
    }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const hairs = new T.BufferGeometry();
  hairs.setAttribute("position", new T.Float32BufferAttribute(strands, 3));
  hairs.setAttribute("color", new T.Float32BufferAttribute(tips, 3));
  hide.add(
    new T.Mesh(geometry, coat),
    new T.LineSegments(
      hairs,
      new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.44 }),
    ),
  );
  rack.traverse((o) => {
    o.castShadow = o.receiveShadow = true;
  });
  return { rack, hide };
}
