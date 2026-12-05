import { expect, type Page, test } from "@playwright/test";
import * as THREE from "three";
import { DistanceDetail } from "../src/scene3d-distance";
import { plotAt, screenAt, setCamera, startFromSave, tile } from "./controls";

if (process.env.CABIN_DETAIL_REVIEW)
  test("measure zoom geometry and synchronised redraw time", async ({ page }) => {
    test.setTimeout(600000);
    await page.goto("/");
    await expect(page.locator(".art-loading")).toHaveCount(1);
    await expect(page.locator(".art-loading")).toBeHidden();
    await page.getByLabel("Graphics").selectOption("Medium");
    for (const distance of [4, 12, 24, 40]) {
      await setCamera(page, { x: 8.5, z: 5, pitch: 0.72, yaw: 0.24, distance });
      console.log(
        distance,
        await page.evaluate(async () => {
          const gl = document
            .querySelector<HTMLCanvasElement>("canvas.scene-3d")
            ?.getContext("webgl2");
          if (!gl) throw Error("Missing WebGL");
          const hook = (
            window as unknown as {
              __cabin3d: { setCamera(f: { yaw: number }): void; resources(): unknown };
            }
          ).__cabin3d;
          const times = [];
          for (let i = 0; i < 21; i++) {
            const start = performance.now();
            hook.setCamera({ yaw: 0.24 + i * 0.002 });
            await new Promise(requestAnimationFrame);
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
            if (i >= 4) times.push(performance.now() - start);
          }
          times.sort((a, b) => a - b);
          return { median: times[8], p95: times[16], resources: hook.resources() };
        }),
      );
      await page.screenshot({ path: `.playwright/detail-${distance}.jpg` });
    }
  });

async function distant(page: Page, code: string) {
  return page.evaluate(async (code) => {
    await new Promise(requestAnimationFrame);
    return (window as unknown as { __cabin3d: { distant(): string[] } }).__cabin3d
      .distant()
      .includes(code);
  }, code);
}
test("a pine keeps its tile through the hysteresis band and live preset changes", async ({
  page,
}) => {
  await page.goto("/");
  const quality = page.getByLabel("Graphics");
  await quality.selectOption("Medium");
  const zoom = async (distance: number, far: boolean) => {
    await setCamera(page, { x: 3.5, z: 3.5, yaw: 0, pitch: 1.2, distance });
    await expect.poll(() => distant(page, "I9")).toBe(far);
  };
  await zoom(6, false);
  await zoom(12, true);
  await zoom(10, true);
  const at = await screenAt(page, 3.5, 0.65, 3.72);
  await page.mouse.click(at.x, at.y);
  await expect(tile(page, "I9")).toHaveAttribute("aria-pressed", "true");
  await zoom(8, false);
  await zoom(10, false);
  await zoom(14, true);
  await quality.selectOption("High");
  await expect.poll(() => distant(page, "I9")).toBe(false);
  await zoom(20, true);
  await quality.selectOption("Ultra");
  await expect.poll(() => distant(page, "I9")).toBe(false);
});
test("distant stock remains selectable and returns to the detailed stack", async ({ page }) => {
  await startFromSave(page, (h) => {
    plotAt(h, "O11").stock.logs = 6;
  });
  await expect(page.locator(".art-loading")).toHaveCount(1);
  await expect(page.locator(".art-loading")).toBeHidden();
  await page.getByLabel("Graphics").selectOption("Medium");
  await setCamera(page, { x: 9.5, z: 5.5, yaw: 0, pitch: 1.3, distance: 15 });
  await expect.poll(() => distant(page, "O11")).toBe(true);
  const at = await screenAt(page, 9.65, 0.26, 5.67);
  await page.mouse.click(at.x, at.y);
  await expect(tile(page, "O11")).toHaveAttribute("aria-pressed", "true");
  await setCamera(page, { distance: 4 });
  await expect.poll(() => distant(page, "O11")).toBe(false);
});

test("instance batches retain placement, tint and shadow flags when optical zoom brings detail back", () => {
  const detail = new DistanceDetail(),
    camera = new THREE.PerspectiveCamera(),
    group = new THREE.Group();
  const near = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 2);
  near.castShadow = near.receiveShadow = true;
  near.setMatrixAt(0, new THREE.Matrix4());
  near.setMatrixAt(1, new THREE.Matrix4().makeTranslation(18, 0, 0));
  near.setColorAt(0, new THREE.Color("red"));
  near.setColorAt(1, new THREE.Color("blue"));
  group.add(near);
  detail.split(group, near, new THREE.TetrahedronGeometry(), near.material);
  const far = group.children[1];
  if (!(far instanceof THREE.InstancedMesh)) throw Error("Missing far batch");
  expect(detail.update(camera)).toBe(true);
  expect([near.count, far.count, far.castShadow, far.receiveShadow]).toEqual([1, 1, true, true]);
  const matrix = new THREE.Matrix4(),
    colour = new THREE.Color();
  far.getMatrixAt(0, matrix);
  far.getColorAt(0, colour);
  expect(matrix.elements[12]).toBe(18);
  expect(colour.getHexString()).toBe("0000ff");
  expect(detail.update(camera)).toBe(false);
  camera.zoom = 2;
  expect(detail.update(camera)).toBe(true);
  expect([near.count, far.count]).toEqual([2, 0]);
});

test("pine detail skips levels on large zooms and holds both boundaries steady", () => {
  const detail = new DistanceDetail(),
    camera = new THREE.PerspectiveCamera(),
    changes: number[] = [];
  detail.trackLevels(new THREE.Vector3(), true, (level) => changes.push(level));
  for (const z of [31, 29, 26, 13, 11, 10, 40, 1]) {
    camera.position.z = z;
    detail.update(camera);
  }
  expect(changes).toEqual([2, 1, 0, 2, 0]);
});
