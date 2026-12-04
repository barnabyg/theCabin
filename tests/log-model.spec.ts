import { expect, test, type Page } from "@playwright/test";
import * as THREE from "three";
import { disposeModel } from "../src/scene3d-assets";
import { coordinate } from "../src/map-grid";
import { objects, screenAt, setCamera, tile } from "./controls";

interface Log {
  tile: { x: number; y: number };
  maps: string[];
  size: number[];
  centre: number[];
}
const logs = (page: Page) =>
  page.evaluate(() =>
    (
      window as unknown as { __cabin3d: { logs(): { status: string; instances: Log[] } } }
    ).__cabin3d.logs(),
  );

test("the packaged log uses correctly scaled textured meshes that select their plot after reload", async ({
  page,
}) => {
  await page.goto("/?prototype=art");
  await expect.poll(async () => (await logs(page)).status).toBe("loaded");
  const before = await logs(page);
  expect(before.instances.length).toBeGreaterThan(0);
  await page.reload();
  await expect.poll(() => logs(page)).toEqual(before);
  const sample =
    before.instances.find((log) => coordinate(log.tile) === "O11") ?? before.instances[0];
  expect(sample.maps).toEqual(["srgb", "", ""]);
  for (const [i, n] of [0.12, 0.12, 0.32].entries()) expect(sample.size[i]).toBeCloseTo(n, 1);
  const [x, y, z] = sample.centre;
  await setCamera(page, { x, z, pitch: 1.25, yaw: 0, distance: 4 });
  const at = await screenAt(page, x, y, z);
  await page.mouse.click(at.x, at.y);
  await expect(tile(page, coordinate(sample.tile))).toHaveAttribute("aria-pressed", "true");
});

test("a missing GLB leaves procedural stock playable and a normal game skips the request", async ({
  page,
}) => {
  let requests = 0;
  await page.route(/\/art\/log-[^/]+\.glb$/, (route) => {
    requests++;
    return route.abort();
  });
  await page.goto("/");
  await expect.poll(async () => (await logs(page)).status).toBe("procedural");
  expect(requests).toBe(0);
  await page.goto("/?prototype=art");
  await expect.poll(() => logs(page)).toEqual({ status: "fallback", instances: [] });
  expect(requests).toBe(1);
  const stock = (await objects(page)).find((s) => s.includes(" logs"));
  if (!stock) throw Error("Expected log stock");
  const code = stock.split(" ")[0];
  await tile(page, code).press("Enter");
  await expect(tile(page, code)).toHaveAttribute("aria-pressed", "true");
});

test("retiring a cloned asset frees shared geometry, materials and maps once", () => {
  const map = new THREE.Texture();
  const material = new THREE.MeshStandardMaterial({ roughnessMap: map, metalnessMap: map });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(), material);
  const root = new THREE.Group().add(mesh, mesh.clone());
  const freed: string[] = [];
  map.addEventListener("dispose", () => freed.push("texture"));
  material.addEventListener("dispose", () => freed.push("material"));
  mesh.geometry.addEventListener("dispose", () => freed.push("geometry"));
  disposeModel(root);
  expect(freed.sort()).toEqual(["geometry", "material", "texture"]);
});
