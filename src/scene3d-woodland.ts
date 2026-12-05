import * as THREE from "three";
import woodlandUrl from "./art/woodland.jpg";
import { canvasTexture } from "./scene3d-common";
import { oakLeaves } from "./scene3d-oak";

function surfaces(image: HTMLImageElement, anisotropy: number) {
  function crop(x: number, y: number) {
    const w = image.naturalWidth / 2,
      h = image.naturalHeight / 2;
    const map = canvasTexture(Math.floor(Math.min(w, h)), anisotropy, (ctx) => {
      ctx.drawImage(
        image,
        x * w + 5,
        y * h + 5,
        w - 10,
        h - 10,
        0,
        0,
        ctx.canvas.width,
        ctx.canvas.height,
      );
    });
    // Mirroring hides hard edges between repeated photographic patches.
    map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping;
    return map;
  }
  const bark = crop(0, 0),
    moss = crop(1, 0),
    gravel = crop(0, 1),
    granite = crop(1, 1);
  return {
    moss,
    gravel,
    granite,
    bark: new THREE.MeshStandardMaterial({
      map: bark,
      bumpMap: bark,
      bumpScale: 0.024,
      roughness: 0.93,
    }),
    leaves: oakLeaves(anisotropy),
  };
}

export async function woodland(anisotropy: number) {
  const image = new Image();
  image.src = woodlandUrl;
  await image.decode();
  return surfaces(image, Math.min(8, anisotropy));
}
