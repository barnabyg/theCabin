import { day, setDay } from "./winter-route";
import { expect, test } from "@playwright/test";
import { Vector3 } from "three";
import { settlerRig } from "../src/scene3d-models";
import {
  action,
  objects,
  pausedClock,
  plotAt,
  setCamera,
  startFromSave,
  rewriteHomestead,
} from "./controls";

test("mixed loads and fill levels follow both palms through movement and replacement artwork", () => {
  const rig = settlerRig();
  const point = (name: string) => {
    const node = rig.root.getObjectByName(name);
    if (!node) throw Error(name);
    return node.getWorldPosition(new Vector3());
  };
  for (const load of [
    { stone: 1, firewood: 1 },
    { stone: 1, fur: 1 },
    { firewood: 1, fur: 1 },
    { food: 2 },
    { wateringCan: 2 },
    { water: 4 },
    { fur: 1 },
    {},
  ]) {
    rig.setLoad(load);
    for (const distant of [false, true]) {
      rig.setDistant(distant);
      rig.pose("carry", 0, 1, 0.06);
      const visible: string[] = [];
      rig.root.traverseVisible((node) => {
        if (node.name.startsWith("held ")) visible.push(node.name.slice(5));
      });
      expect(visible.sort()).toEqual(Object.keys(load).sort());
      const high = point("carried goods").y;
      rig.pose("lift", 0.5, 0, 0);
      const centre = point("left palm").lerp(point("right palm"), 0.5);
      expect(point("carried goods").distanceTo(centre)).toBeLessThan(1e-6);
      expect(centre.y).toBeLessThan(high - 0.2);
    }
  }
});

test("pick up and set down exchange the plot and pack at contact without delaying the clock", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await pausedClock(page);
  await startFromSave(page, (h) => {
    h.load.firewood = 1;
    plotAt(h, "L11").stock.stone = 1;
  });
  await page.clock.runFor(100);
  const ground = async () =>
    (await objects(page)).some((v) => v.startsWith("L11 ") && v.includes("1 stone"));
  await action(page, /^Pick up stone/);
  await page.clock.runFor(200);
  await expect(page.locator("#load")).toContainText("2/2");
  expect(await ground()).toBe(true);
  await page.clock.runFor(400);
  expect(await ground()).toBe(false);
  await action(page, /^Set down stone/);
  await page.clock.runFor(200);
  expect(await ground()).toBe(false);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.runFor(150);
  expect(await ground()).toBe(true);
  await expect(page.locator("#load")).toContainText("0/2");
});

if (process.env.CABIN_CARRY_REVIEW) {
  test.use({
    channel: "msedge",
    launchOptions: { args: ["--enable-gpu", "--force-high-performance-gpu"] },
  });
  test("review loaded hands", async ({ page }, info) => {
    test.setTimeout(360000);
    await page.goto("/");
    for (const winter of [false, true])
      for (const load of [
        { stone: 1, firewood: 1 },
        { fur: 1 },
        { food: 2 },
        { water: 4 },
        { logs: 1 },
      ]) {
        await rewriteHomestead(page, (h) => {
          Object.assign(h.load, Object.fromEntries(Object.keys(h.load).map((k) => [k, 0])), load);
          setDay(h, winter ? day.winter : 1, winter ? 15 : 334);
        });
        await page.getByRole("button", { name: "Hide panels" }).click();
        for (const yaw of [-2.78, -1.58])
          for (const distance of [12, 1.25]) {
            await setCamera(page, {
              x: 6.5,
              z: 5.57,
              y: 0.3,
              yaw,
              pitch: distance > 5 ? 0.72 : 0.24,
              distance,
            });
            await page.locator("canvas.scene-3d").screenshot({
              path: info.outputPath(
                `${[winter, Object.keys(load)[0], yaw, distance].join("-")}.jpg`,
              ),
              quality: 92,
            });
          }
        if ("stone" in load)
          console.log(
            winter,
            await page.evaluate(async () => {
              const scene = (
                window as unknown as { __cabin3d: { setCamera(f: { yaw: number }): void } }
              ).__cabin3d;
              const times: number[] = [];
              for (let i = -30; i <= 120; i++) {
                scene.setCamera({ yaw: i / 45 });
                const t = await new Promise<number>(requestAnimationFrame);
                if (i >= 0) times.push(t);
              }
              const frames = times
                .slice(1)
                .map((t, i) => t - times[i])
                .sort((a, b) => a - b);
              const gl = document
                .querySelector<HTMLCanvasElement>("canvas.scene-3d")
                ?.getContext("webgl2");
              const ext = gl?.getExtension("WEBGL_debug_renderer_info");
              return {
                gpu: ext && gl?.getParameter(ext.UNMASKED_RENDERER_WEBGL),
                load: performance.getEntriesByType("navigation")[0].duration,
                fps: 120000 / (times[120] - times[0]),
                median: frames[59],
                p95: frames[113],
              };
            }),
          );
        await page.getByRole("button", { name: "Show panels" }).click();
      }
  });
}
