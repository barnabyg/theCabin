import { expect, test } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { freshStock } from "../src/world";
import { plotModel3d, logPile3d, settlerRig } from "../src/scene3d-models";
import { Mesh } from "../src/mesh";
import { laidLogs } from "../src/log-layout";
import { plotAt, setCamera, startFromSave, look } from "./controls";
import { setDay, day } from "./winter-route";

test("stock grows in stable pieces, caps its display and disappears when depleted", () => {
  for (const [kind, limit] of [
    ["logs", 6],
    ["stone", 4],
    ["firewood", 6],
  ] as const) {
    const model = (count: number) =>
      plotModel3d({ timber: null, stock: { ...freshStock(), [kind]: count } }, 0, 0, 0, 19).raw;
    expect(model(0)).toEqual([]);
    const one = model(1),
      full = model(limit);
    expect(one.length).toBeGreaterThan(0);
    expect(full.length).toBeGreaterThan(one.length);
    expect(full.slice(0, one.length)).toEqual(one);
    expect(model(100)).toEqual(full);
    for (const v of full.flatMap((face) => face.vertices))
      if (!v.every(Number.isFinite) || Math.abs(v[0]) > 0.5 || Math.abs(v[2]) > 0.5)
        throw Error(`${kind} outside plot`);
  }
});

test("stems rest in the gaps and retain their envelope at distance", () => {
  for (const alongX of [false, true]) {
    const logs = laidLogs(0, 0, 6, alongX);
    for (const [i, a] of logs.entries())
      for (const b of logs.slice(0, i)) {
        expect(
          Math.hypot(alongX ? a.z - b.z : a.x - b.x, a.height - b.height),
        ).toBeGreaterThanOrEqual(0.119);
      }
    const near = new Mesh(),
      far = new Mesh();
    logPile3d(near, 0, 0, 0, 6, 9, alongX);
    logPile3d(far, 0, 0, 0, 6, 9, alongX, true);
    expect(near.raw.length).toBeGreaterThan(far.raw.length);
    for (const mesh of [near, far]) {
      const heights = mesh.raw.flatMap((f) => f.vertices.map((v) => v[1]));
      expect(Math.max(...heights)).toBeCloseTo(0.328, 1);
    }
  }
});

test("the carrier shows each stone or split piece and empties both hands", () => {
  const rig = settlerRig(false);
  const visible = () => {
    let count = 0;
    rig.root.traverseVisible((node) => {
      if (node.type === "Mesh") count++;
    });
    return count;
  };
  const empty = visible();
  for (const kind of ["stone", "firewood"] as const) {
    rig.carry(kind, 2);
    expect(visible()).toBe(empty + 2);
    rig.carry(kind, 1);
    expect(visible()).toBe(empty + 1);
    rig.carry(undefined);
    expect(visible()).toBe(empty);
  }
});

test("review raw stock from two bearings and distances", async ({ page }) => {
  test.skip(!process.env.CABIN_STOCK_REVIEW, "Opt-in visual review");
  test.setTimeout(360000);
  await mkdir(".playwright/stock", { recursive: true });
  for (const winter of [false, true]) {
    await startFromSave(page, (home) => {
      setDay(home, winter ? day.winter : 1, winter ? 12 : 350);
      plotAt(home, "P9").stock.firewood = 6;
      plotAt(home, "Q9").stock.logs = 6;
      plotAt(home, "R9").stock.stone = 4;
    });
    await expect(page.locator("#terrain canvas")).toBeVisible();
    console.log(await look(page));
    const hide = page.getByRole("button", { name: "Hide panels" });
    if (await hide.isVisible()) await hide.click();
    for (const yaw of [0, 1.2])
      for (const distance of [12, 3]) {
        await setCamera(page, { x: 11.5, z: 3.65, pitch: 0.72, yaw, distance });
        await page.locator("#terrain canvas").screenshot({
          path: `.playwright/stock/${[winter ? "winter" : "autumn", yaw, distance].join("-")}.jpg`,
          quality: 90,
        });
      }
    console.log(
      await page.evaluate(async () => {
        const gl = document
          .querySelector<HTMLCanvasElement>("#terrain canvas")
          ?.getContext("webgl2");
        const ext = gl?.getExtension("WEBGL_debug_renderer_info");
        const times: number[] = [];
        const scene = (window as unknown as { __cabin3d: { setCamera(f: { yaw: number }): void } })
          .__cabin3d;
        for (let i = 0; i < 41; i++) {
          scene.setCamera({ yaw: i / 40 });
          times.push(await new Promise<number>((resolve) => requestAnimationFrame(resolve)));
        }
        const frames = times
          .slice(1)
          .map((v, i) => v - times[i])
          .sort((a, b) => a - b);
        return {
          renderer: ext && gl?.getParameter(ext.UNMASKED_RENDERER_WEBGL),
          loadMs: (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming)
            .loadEventEnd,
          medianMs: frames[19],
          p95Ms: frames[37],
        };
      }),
    );
  }
});
