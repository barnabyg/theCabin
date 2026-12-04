import { test, expect } from "@playwright/test";
// Run alone so other browser workers do not distort the timing sample.
if (process.env.CABIN_ART_REVIEW)
  test("capture review evidence", async ({ page }) => {
    test.setTimeout(900000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 200));
    });
    for (const mode of ["original", "art"]) {
      for (const time of ["day", "dusk"]) {
        await page.goto(`/?prototype=${mode}&time=${time}&lighting=full`);
        await page.waitForLoadState("networkidle");
        const select = page.getByLabel("Preview viewpoint");
        await expect(select).toBeVisible();
        await page.getByRole("button", { name: "Hide panels" }).click();
        for (const shot of await select.locator("option").allTextContents()) {
          await select.selectOption(shot);
          await page.evaluate(
            () =>
              new Promise((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))),
              ),
          );
          await page.screenshot({
            path: `.playwright/${mode}-${time}-${shot}.jpg`,
            quality: 90,
            timeout: 90000,
          });
        }
        await select.selectOption("Clearing");
        console.log(
          mode,
          time,
          await page.evaluate(async () => {
            const gl = document
              .querySelector<HTMLCanvasElement>("canvas.scene-3d")
              ?.getContext("webgl2");
            if (!gl) throw Error("Missing WebGL");
            const ext = gl.getExtension("WEBGL_debug_renderer_info");
            const info = (
              window as unknown as { __cabin3d: { setCamera(f: { yaw: number }): void } }
            ).__cabin3d;
            const times: number[] = [];
            for (let i = 0; i < 32; i++) {
              const t = performance.now();
              info.setCamera({ yaw: i * 0.012 });
              await new Promise((resolve) => requestAnimationFrame(resolve));
              gl.finish();
              if (i > 1) times.push(performance.now() - t);
            }
            times.sort((a, b) => a - b);
            return {
              gpu: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
              buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
              load: performance.getEntriesByType("navigation")[0].duration,
              heap: (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory
                ?.usedJSHeapSize,
              median: times[15],
              p95: times[28],
              browser: navigator.userAgent,
            };
          }),
        );
      }
    }
    expect(errors).toEqual([]);
  });
