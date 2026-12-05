import * as THREE from "three";
import { geometryOf, modelMaterial } from "./scene3d-common";
import { groundHidePicture } from "./scene3d-fur";
import { finishedModel } from "./scene3d-ghost";
import { plotModel3d } from "./scene3d-models";
import { freshStock, type Homestead, type Material } from "./world";

// Frame the actual projected silhouette. A bounding sphere wastes space on low
// beds and long logs, and its centre need not be the centre of the picture.
function frame(geometry: THREE.BufferGeometry, aspect: number, elevation: number) {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 100);
  camera.position.set(0.55, elevation, 1).normalize().multiplyScalar(10);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const bounds = new THREE.Box3();
  const point = new THREE.Vector3();
  const vertices = geometry.getAttribute("position");
  for (let i = 0; i < vertices.count; i++) {
    point.fromBufferAttribute(vertices, i).applyMatrix4(camera.matrixWorldInverse);
    bounds.expandByPoint(point);
  }
  const centre = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const half = Math.max(size.y, size.x / aspect) / (2 * 0.88);
  camera.left = centre.x - half * aspect;
  camera.right = centre.x + half * aspect;
  camera.bottom = centre.y - half;
  camera.top = centre.y + half;
  camera.updateProjectionMatrix();
  return camera;
}

// Illustrations identify a material. The adjacent count remains authoritative.
function sample(material: Material) {
  if (material === "fur") return groundHidePicture();
  const stock = freshStock();
  stock[material] = material === "logs" || material === "firewood" ? 5 : 2;
  return geometryOf([plotModel3d({ timber: null, stock }, 0, 0, 0, 1)]);
}

export function startPictures(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
  sun.position.set(-4, 8, 6);
  scene.add(new THREE.HemisphereLight(0xdfeaff, 0x4d5a35, 1.4), sun);
  function draw(target: HTMLCanvasElement, geometry: THREE.BufferGeometry, elevation: number) {
    const brush = target.getContext("2d");
    const { width, height } = target;
    if (!brush || !width || !height) return false;
    const object = new THREE.Mesh(geometry, modelMaterial);
    const camera = frame(geometry, width / height, elevation);
    const output = new THREE.WebGLRenderTarget(width, height);
    output.texture.colorSpace = THREE.SRGBColorSpace;
    const previous = renderer.getRenderTarget();
    const clear = renderer.getClearColor(new THREE.Color());
    const alpha = renderer.getClearAlpha();
    const pixels = new Uint8Array(width * height * 4);
    scene.add(object);
    try {
      renderer.setRenderTarget(output);
      renderer.setClearColor(0, 0);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(output, 0, 0, width, height, pixels);
    } finally {
      renderer.setRenderTarget(previous);
      renderer.setClearColor(clear, alpha);
      output.dispose();
      scene.remove(object);
    }
    // WebGL rows run bottom to top.
    const image = brush.createImageData(width, height);
    const row = width * 4;
    for (let y = 0; y < height; y++)
      image.data.set(pixels.subarray((height - 1 - y) * row, (height - y) * row), y * row);
    brush.putImageData(image, 0, 0);
    return true;
  }
  const pictures = new Map<Material, string>();
  return {
    thumbnail: (target: HTMLCanvasElement, kind: Homestead["planKind"]) =>
      draw(target, finishedModel(kind, "south"), 0.7),
    resourcePicture(material: Material) {
      let url = pictures.get(material);
      if (!url) {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 96;
        const geometry = sample(material);
        try {
          if (!draw(canvas, geometry, material === "fur" ? 2 : 0.9))
            return document.createTextNode("");
          url = canvas.toDataURL();
          pictures.set(material, url);
        } finally {
          geometry.dispose();
        }
      }
      const image = document.createElement("img");
      image.className = "resource-picture";
      image.alt = "";
      image.src = url;
      return image;
    },
  };
}
