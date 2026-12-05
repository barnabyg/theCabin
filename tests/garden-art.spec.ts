import { mkdir } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { geometryOf } from "../src/scene3d-common";
import { Mesh } from "../src/mesh";
import { basket, gardenBed, vessel } from "../src/scene3d-garden";
import { settlerRig } from "../src/scene3d-models";
import { action, plotAt, readSave, setCamera, standAt, startFromSave, walkTo } from "./controls";
import { day, finishedPantry, setDay } from "./winter-route";

test("sown, germinating and mature beds show growth and moisture", () => {
  for (const variety of ["turnip", "squash"] as const) {
    const bed = (days?: number, moist = 0, watered = false) => {
      const mesh = new Mesh();
      gardenBed(
        mesh,
        {
          kind: "Garden",
          crop: days === undefined ? undefined : { variety, days, moist, watered },
        },
        0,
        0,
        11,
      );
      return mesh.raw;
    };
    const ripe = variety === "turnip" ? 45 : 100;
    expect(bed(0).length).toBeGreaterThan(bed().length);
    expect(bed(1).length).toBeGreaterThan(bed(0).length);
    expect(bed(ripe).length).toBeGreaterThan(bed(1).length);
    expect(bed(ripe)).toEqual(bed(ripe + 1));
    expect(bed(12, 2)[0].color).not.toBe(bed(12)[0].color);
    expect(bed(12, 7, true).length).toBeGreaterThan(bed(12, 2).length);
    for (const v of bed(ripe).flatMap((f) => f.vertices))
      if (!v.every(Number.isFinite) || Math.abs(v[0]) > 0.5 || Math.abs(v[2]) > 0.5)
        throw Error("Crop escaped its plot");
  }
});

test("winter snow covers bare soil while leaving crops and water visible", () => {
  const m = new Mesh();
  gardenBed(m, { kind: "Garden", crop: { variety: "turnip", days: 45, watered: false } }, 0, 0, 1);
  vessel(m, 1, 0, 0, 4);
  const g = geometryOf([m]);
  const mask = g.getAttribute("shedSnow");
  expect(mask.count).toBe(g.getAttribute("position").count);
  expect(mask.getX(0)).toBe(0);
  expect(Array.from(mask.array)).toContain(255);
  expect(Array.from(mask.array).some((n) => n > 0 && n < 255)).toBe(true);
  g.dispose();
});

test("portion counts fill the basket and pail on the ground and switch the carried model", () => {
  const small = new Mesh(),
    full = new Mesh();
  basket(small, 0, 0, 0, 1);
  basket(full, 0, 0, 0, 8);
  expect(full.raw.length).toBeGreaterThan(small.raw.length);
  const level = (n: number) => {
    const m = new Mesh();
    vessel(m, 0, 0, 0, n);
    return m.raw.find((f) => f.color === 0x40727b)?.vertices[0][1];
  };
  expect(level(4)).toBeGreaterThan(level(1) ?? Infinity);
  const rig = settlerRig(false);
  const visible = () => {
    const ids: number[] = [];
    rig.root.traverseVisible((node) => {
      if (node.type === "Mesh") ids.push(node.id);
    });
    return ids;
  };
  const empty = visible();
  for (const material of ["food", "water", "wateringCan"] as const) {
    rig.carry(material, 1);
    const one = visible();
    rig.carry(material, 2);
    expect(visible()).toHaveLength(empty.length + 1);
    expect(visible()).not.toEqual(one);
    rig.carry(undefined);
    expect(visible()).toEqual(empty);
  }
});

test("a saved mature squash bed yields food that can be carried into pantry storage", async ({
  page,
}) => {
  await startFromSave(page, (h) => {
    standAt(h, "M10");
    plotAt(h, "M10").site = {
      kind: "Garden",
      crop: { variety: "squash", days: 100, watered: false, moist: 0 },
    };
    finishedPantry(h, "N10");
  });
  await expect(page.locator("#inspect")).toContainText("Ready to harvest");
  await action(page, /^Harvest squash/);
  await expect(page.locator("#inspect")).toContainText("12 food");
  await action(page, /^Pick up food/);
  await walkTo(page, "N10");
  await action(page, /^Store harvest/);
  await action(page, /^Save First winter/);
  await page.reload();
  await expect(page.getByRole("button", { name: /^Withdraw 1 portion/ })).toBeEnabled();
  const h = (await readSave(page)).market.homestead;
  expect(plotAt(h, "M10").site?.crop).toBeUndefined();
  expect(plotAt(h, "M10").stock.food).toBe(10);
  expect(plotAt(h, "N10").site?.stored).toBe(2);
});

if (process.env.CABIN_GARDEN_REVIEW)
  test("review growth, supplies and seasonal lighting", async ({ page }) => {
    test.setTimeout(360000);
    const dir = ".playwright/garden";
    await mkdir(dir, { recursive: true });
    const errors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("pageerror", (e) => errors.push(e.message));
    for (const winter of [false, true]) {
      await startFromSave(page, (h) => {
        setDay(h, winter ? day.winter : day.rain - 1, winter ? 15 : 330);
        for (const [code, variety, days, moist] of [
          ["P9", "turnip", 0, 0],
          ["Q9", "turnip", 12, 7],
          ["R9", "turnip", 45, 0],
          ["P10", "squash", 100, 2],
        ] as const) {
          plotAt(h, code).site = {
            kind: "Garden",
            crop: { variety, days, moist, watered: moist === 7 },
          };
        }
        plotAt(h, "Q10").site = { kind: "Garden" };
        plotAt(h, "Q10").stock.food = 8;
        Object.assign(plotAt(h, "R10").stock, { water: 4, wateringCan: 1, food: 2 });
      });
      const hide = page.getByRole("button", { name: "Hide panels" });
      if (await hide.isVisible()) await hide.click();
      for (const yaw of [0, 1.2])
        for (const distance of [12, 4]) {
          await setCamera(page, { x: 11.5, z: 4, pitch: 0.87, yaw, distance });
          await page.locator("canvas.scene-3d").screenshot({
            path: `${dir}/${[winter ? "winter" : "autumn", yaw, distance].join("-")}.jpg`,
            quality: 93,
          });
        }
      console.log(
        await page.evaluate(async () => {
          const gl = document
            .querySelector<HTMLCanvasElement>("canvas.scene-3d")
            ?.getContext("webgl2");
          if (!gl) throw Error("Missing WebGL");
          const debug = gl.getExtension("WEBGL_debug_renderer_info");
          if (!debug) throw Error("Renderer unavailable");
          const hook = (window as unknown as { __cabin3d: { setCamera(f: { yaw: number }): void } })
            .__cabin3d;
          const times: number[] = [];
          for (let i = -30; i <= 180; i++) {
            hook.setCamera({ yaw: i / 100 });
            const t = await new Promise<number>((resolve) => requestAnimationFrame(resolve));
            if (i >= 0) times.push(t);
          }
          const frames = times
            .slice(1)
            .map((t, i) => t - times[i])
            .sort((a, b) => a - b);
          return {
            renderer: gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),
            loadMs: performance.getEntriesByType("navigation")[0].duration,
            median: frames[89],
            p95: frames[170],
            fps: 180000 / (times[180] - times[0]),
          };
        }),
      );
    }
    expect(errors).toEqual([]);
  });
