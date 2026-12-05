import { expect, type Page, test } from "@playwright/test";
import { Box3, Mesh } from "three";
import { settlerRig } from "../src/scene3d-models";
import {
  action,
  pausedClock,
  rewriteHomestead,
  screenAt,
  selectTile,
  setCamera,
  walkTo,
} from "./controls";

test("each planted boot stays on the floor and holds its ground while the other clears it", () => {
  const rig = settlerRig();
  const bounds = (name: string) => {
    rig.root.updateMatrixWorld(true);
    const boot = rig.root.getObjectByName(name);
    if (!boot) throw Error(name);
    return new Box3().setFromObject(boot, true);
  };
  for (const distant of [false, true]) {
    rig.setDistant(distant);
    rig.pose("idle", 0, 0, 0);
    for (const name of ["left boot", "right boot"]) expect(bounds(name).min.y).toBeCloseTo(0, 5);
    for (const [stance, air] of [
      ["left boot", "right boot"],
      ["right boot", "left boot"],
    ]) {
      let planted: number | undefined;
      for (let i = 1; i <= 12; i++) {
        rig.root.position.z += 0.21 / 12;
        rig.pose("walk", 0, 1, 0.21 / 12);
        const foot = bounds(stance);
        expect(foot.min.y).toBeCloseTo(0, 5);
        planted ??= foot.min.z;
        expect(foot.min.z).toBeCloseTo(planted, 5);
        if (i === 6) expect(bounds(air).min.y).toBeGreaterThan(0.03);
      }
    }
    rig.pose("lift", 0.5, 0, 0);
    expect(bounds("left boot").min.y).toBeCloseTo(0, 5);
  }
});
test("distance simplifies the same clothed figure without losing the pack or carried load", () => {
  const rig = settlerRig();
  rig.carry("stone", 2);
  const count = () => {
    let vertices = 0;
    rig.root.traverseVisible((node) => {
      if (node instanceof Mesh) vertices += node.geometry.attributes.position.count;
    });
    return vertices;
  };
  const close = count();
  rig.setDistant(true);
  expect(count()).toBeLessThan(close / 2);
  expect(rig.root.getObjectByName("worn tool pack")?.visible).toBe(true);
  rig.setDistant(false);
  expect(count()).toBe(close);
});
type State = { pose: string; figure: { heading: number; x: number; z: number; glance: number } };
const state = (page: Page) =>
  page.evaluate(() => (window as unknown as { __cabin3d: { detail(): State } }).__cabin3d.detail());
test("turn, stop, pick the settler and switch to reduced motion mid-walk", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await pausedClock(page);
  await page.goto("/");
  await page.clock.runFor(100);
  const start = await state(page);
  await page.clock.runFor(800);
  expect((await state(page)).figure.glance).not.toBe(start.figure.glance);
  await walkTo(page, "M11");
  await page.clock.runFor(80);
  const turning = await state(page);
  expect(turning.figure.heading).not.toBe(start.figure.heading);
  await page.clock.runFor(3000);
  const stopped = await state(page);
  expect(stopped.pose).toBe("idle");
  expect(Math.sin(stopped.figure.heading)).toBeCloseTo(1, 4);
  await selectTile(page, "L11");
  await setCamera(page, { x: 7.5, z: 5.57, y: 0.3, yaw: 1.5, pitch: 0.45, distance: 2 });
  await page.clock.runFor(200);
  const point = await screenAt(page, 7.5, 0.45, 5.57);
  await page.mouse.click(point.x, point.y);
  await expect(page.getByRole("button", { name: "M11", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await walkTo(page, "L11");
  await page.clock.runFor(200);
  expect((await state(page)).pose).toBe("walk");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.runFor(100);
  expect(await state(page)).toMatchObject({ pose: "idle", figure: { x: 6.5, glance: 0 } });
  await page.clock.runFor(800);
  expect((await state(page)).figure.glance).toBe(0);
});

if (process.env.CABIN_SETTLER_REVIEW) {
  test.use({
    channel: "msedge",
    launchOptions: { args: ["--enable-gpu", "--force-high-performance-gpu"] },
  });
  test("settler review", async ({ page }, info) => {
    test.setTimeout(360000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.goto("/");
    const capture = async (name: string, yaw: number, distance: number, x = 6.5, z = 5.57) => {
      const hide = page.getByRole("button", { name: "Hide panels" });
      if (await hide.isVisible()) await hide.click();
      await setCamera(page, {
        x,
        z,
        y: name.endsWith("portrait") ? 0.45 : 0.33,
        yaw,
        pitch: distance > 5 ? 0.72 : 0.18,
        distance,
      });
      if (name === "walk" || name === "carry") await page.clock.runFor(32);
      await page
        .locator("canvas.scene-3d")
        .screenshot({ path: info.outputPath(`${name}.jpg`), quality: 92 });
      const show = page.getByRole("button", { name: "Show panels" });
      if (await show.isVisible()) await show.click();
    };
    for (const light of ["day", "dusk"]) {
      await rewriteHomestead(page, (h) => {
        h.daylight = light === "day" ? 334 : 15;
      });
      for (const yaw of [-2.63, -0.85])
        for (const distance of [1.1, 12])
          await capture([light, yaw, distance].join("-"), yaw, distance);
      await capture(`${light}-portrait`, -2.63, 0.75);
      console.log(
        light,
        await page.evaluate(async () => {
          const canvas = document.querySelector<HTMLCanvasElement>("canvas.scene-3d");
          const gl = canvas?.getContext("webgl2");
          if (!gl) throw Error("No WebGL");
          const ext = gl.getExtension("WEBGL_debug_renderer_info");
          const scene = (
            window as unknown as {
              __cabin3d: { setCamera(f: { yaw: number; distance: number }): void };
            }
          ).__cabin3d;
          const t: number[] = [];
          for (let i = -40; i <= 180; i++) {
            scene.setCamera({ yaw: i / 55, distance: 2 });
            const n = await new Promise<number>(requestAnimationFrame);
            if (i >= 0) t.push(n);
          }
          const d = t
            .slice(1)
            .map((v, i) => v - t[i])
            .sort((a, b) => a - b);
          return {
            gpu: gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
            load: performance.getEntriesByType("navigation")[0].duration,
            fps: 180000 / (t[180] - t[0]),
            median: d[89],
            p95: d[170],
          };
        }),
      );
    }
    await rewriteHomestead(page, (h) => {
      h.daylight = 334;
    });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await pausedClock(page);
    await page.reload();
    await page.clock.runFor(150);
    await walkTo(page, "M11");
    await page.clock.runFor(620);
    expect((await state(page)).pose).toBe("walk");
    const f = (await state(page)).figure;
    await capture("walk", 0.18, 1.35, f.x, f.z);
    await page.clock.runFor(2400);
    await walkTo(page, "N12");
    await page.clock.runFor(3000);
    await action(page, /^Collect 1 fur/);
    await page.clock.runFor(1300);
    await capture("carry", 0.85, 1.3, 8.5, 6.57);
    expect(errors).toEqual([]);
  });
}
