import { expect, test } from "@playwright/test";
import { cabinRecord, setCamera, startFromSave } from "./controls";

// Run separately with one worker so simultaneous renders do not skew timings.
if (process.env.CABIN_LIGHT_REVIEW)
  for (const minutes of [334, 15])
    for (const mode of ["Medium", "High"]) {
      test(`lighting ${mode}, ${minutes} minutes remaining`, async ({ page }, info) => {
        test.setTimeout(240000);
        const errors: string[] = [];
        page.on("console", (msg) => {
          if (msg.type() === "error") errors.push(msg.text());
        });
        await startFromSave(
          page,
          (h) => {
            h.daylight = minutes;
            h.cabins = [cabinRecord(2, { delivered: { logs: 4, stone: 0 } })];
          },
          "/?rules=quick",
        );
        await page.getByLabel("Graphics").selectOption(mode);
        await expect(page.locator("canvas.scene-3d")).toBeVisible();
        await setCamera(page, { x: 11.5, z: 4.6, distance: 5.2, yaw: 0.35, pitch: 0.7 });
        const perf = await page.evaluate(async () => {
          const canvas = document.querySelector<HTMLCanvasElement>("canvas.scene-3d");
          if (!canvas) throw Error("Missing scene");
          const gl = canvas.getContext("webgl2");
          if (!gl) throw Error("Missing WebGL");
          const h = (window as unknown as { __cabin3d: { setCamera(f: { yaw: number }): void } })
            .__cabin3d;
          const samples = [];
          const wait = () => new Promise(requestAnimationFrame);
          for (let i = 0; i < 14; i++) {
            const start = performance.now();
            h.setCamera({ yaw: 0.35 });
            await wait();
            // Wait for the GPU to finish the requested redraw before timing the next.
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
            if (i >= 3) samples.push(performance.now() - start);
          }
          return {
            w: canvas.width,
            h: canvas.height,
            aa: gl.getContextAttributes()?.antialias,
            renderer: gl.getParameter(
              gl.getExtension("WEBGL_debug_renderer_info")?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER,
            ),
            median: samples.sort((a, b) => a - b)[5],
            samples,
          };
        });
        console.log(mode, minutes, perf);

        await page.screenshot({ path: info.outputPath(`${mode}${minutes}.png`) });
        expect(errors).toEqual([]);
      });
    }
