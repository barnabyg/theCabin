import { expect, type Page, test } from "@playwright/test";
import { Mesh } from "three";
import { pelt } from "../src/scene3d-fur";
import { action, rewriteHomestead, screenAt, setCamera, tile, walkTo } from "./controls";
import { day, finishedPantry, openWinter, rest, setDay } from "./winter-route";

const pelts = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as { __cabin3d: { pelts(): string[] } }).__cabin3d.pelts(),
  );

test("the rack stays pickable with a full pack and resets independently of dropped fur", async ({
  page,
}) => {
  await openWinter(page, ({ market }) => {
    market.homestead.load.food = 2;
  });
  await setCamera(page, { x: 8.25, z: 6.9, pitch: 0.65, yaw: 0, distance: 3 });
  const point = await screenAt(page, 8.25, 0.24, 6.94);
  await page.mouse.click(point.x, point.y);
  const rack = tile(page, "N12");
  await expect(rack).toHaveAttribute("aria-pressed", "true");
  await expect(rack).toHaveAccessibleDescription(/Fur available/);
  await walkTo(page, "N12");
  await expect(page.getByRole("button", { name: /^Collect 1 fur/ })).toBeDisabled();
  expect(await pelts(page)).toEqual(["rail"]);
  await action(page, /^Set down food/);
  await action(page, /^Collect 1 fur/);
  expect(await pelts(page)).toEqual(["arms"]);
  await expect(rack).toHaveAccessibleDescription("Trapline checked today");
  await walkTo(page, "N11");
  await action(page, /^Set down fur/);
  await action(page, /^Save First winter/);
  await page.reload();
  await expect(rack).toHaveAccessibleDescription("Trapline checked today");
  expect(await pelts(page)).toEqual(["ground"]);
  await rest(page);
  await expect(rack).toHaveAccessibleDescription(/Fur available/);
  expect(await pelts(page)).toEqual(["ground", "rail"]);
  await action(page, /^Pick up fur/);
  await expect(page.locator("#load")).toHaveText("1 fur (1/2)");
  expect(await pelts(page)).toEqual(["arms", "rail"]);
  await walkTo(page, "N12");
  await action(page, /^Collect 1 fur/);
  expect(await pelts(page)).toEqual(["arms", "arms"]);
});

test("all three hide poses share reusable geometry and shed fine hair at distance", () => {
  for (const pose of ["rail", "ground", "arms"] as const) {
    const a = pelt(pose),
      b = pelt(pose);
    const [near, far] = a.levels.map(({ object }) => {
      if (!(object instanceof Mesh)) throw Error("Missing coat");
      return object.geometry;
    });
    expect(near.attributes.position.count).toBeGreaterThan(far.attributes.position.count);
    expect(b.levels[0].object).toBeInstanceOf(Mesh);
    expect((b.levels[0].object as Mesh).geometry).toBe(near);
    a.visible = false;
    expect(b.visible).toBe(true);
  }
});

if (process.env.CABIN_FUR_REVIEW)
  test("review the rail, carried and dropped fur", async ({ page }, info) => {
    test.setTimeout(300000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await openWinter(page);
    const capture = async (name: string, yaw: number, distance: number, x = 8.25, z = 6.9) => {
      const frame = { x, y: 0.21, z, pitch: 0.58, yaw, distance };
      await setCamera(page, frame);
      await page
        .locator("canvas.scene-3d")
        .screenshot({ path: info.outputPath(`${name}.jpg`), quality: 93 });
    };
    for (const winter of [false, true]) {
      await rewriteHomestead(page, (h) => setDay(h, winter ? day.winter : 1, winter ? 15 : 340));
      for (const yaw of [0, 1.1])
        for (const distance of [0.9, 3, 12])
          await capture(
            [winter ? "winter-dusk" : "autumn", yaw, distance].join("-"),
            yaw,
            distance,
          );
      console.log(
        await page.evaluate(async () => {
          const canvas = document.querySelector<HTMLCanvasElement>("canvas.scene-3d");
          const gl = canvas?.getContext("webgl2");
          if (!gl) throw Error("Missing WebGL");
          const ext = gl.getExtension("WEBGL_debug_renderer_info");
          const scene = (
            window as unknown as { __cabin3d: { setCamera(f: { yaw: number }): void } }
          ).__cabin3d;
          const times: number[] = [];
          for (let i = -40; i <= 180; i++) {
            scene.setCamera({ yaw: i / 100 });
            const t = await new Promise<number>((resolve) => requestAnimationFrame(resolve));
            if (i >= 0) times.push(t);
          }
          const frames = times
            .slice(1)
            .map((t, i) => t - times[i])
            .sort((a, b) => a - b);
          return {
            renderer: gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER),
            loadMs: performance.getEntriesByType("navigation")[0].duration,
            fps: 180000 / (times[180] - times[0]),
            median: frames[89],
            p95: frames[170],
          };
        }),
      );
    }
    await rewriteHomestead(page, (h) => setDay(h, 1, 340));
    await walkTo(page, "N12");
    await action(page, /^Collect 1 fur/);

    await walkTo(page, "N11");
    await capture("carried", 2.8, 1.5, 8.5, 5.6);
    await action(page, /^Set down fur/);
    await capture("dropped", 0.4, 1.5, 8.8, 5.76);
    await rest(page);
    await rewriteHomestead(page, (h) => finishedPantry(h, "N12", 3, 2));
    await capture("pantry", 0.25, 4);
    expect(errors).toEqual([]);
  });
