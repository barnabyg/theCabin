import { execFileSync } from "node:child_process";
import { expect, type Page, test } from "@playwright/test";
import { objects, setCamera, startFromSave } from "./controls";
import { finishedCabin, setDay } from "./winter-route";

const review = process.env.CABIN_REVIEW;
async function scene(page: Page, preset: string, day: number, stage: number, light: number) {
  await startFromSave(page, (h) => {
    setDay(h, day, light);
    finishedCabin(h);
    h.cabins[0].stage = stage;
  });
  await page.getByRole("combobox", { name: "Graphics" }).selectOption(preset);
  await expect
    .poll(async () => (await objects(page)).map((item) => item.split(",")[0]))
    .toContain(`P9 cabin south stage ${stage}`);
}
for (const preset of ["Medium", "High", "Ultra"]) {
  test(`matched views ${preset}`, async ({ page }, info) => {
    test.skip(review !== "views");
    test.setTimeout(600000);
    for (const [day, stage, light] of [
      [1, 0, 300],
      [36, 1, 300],
      [45, 2, 15],
      [52, 3, 300],
      [71, 4, 300],
      [72, 5, 300],
    ]) {
      await scene(page, preset, day, stage, light);
      const hide = page.getByRole("button", { name: "Hide panels" });
      if (await hide.isVisible()) await hide.click();
      for (const [distance, yaw] of [
        [18, 0],
        [7, 1.2],
      ]) {
        await setCamera(page, { x: 11.5, z: 4.5, y: 0.55, pitch: 0.9, distance, yaw });
        await page.locator("canvas.scene-3d").screenshot({
          path: info.outputPath(`${preset}-day${day}-stage${stage}-zoom${distance}.png`),
        });
      }
    }
  });
  for (const width of [1920, 2560, 3840]) {
    test(`motion ${preset} ${width}`, async ({ page, browser }, info) => {
      test.skip(review !== "motion");
      test.setTimeout(300000);
      await page.bringToFront();
      await page.setViewportSize({ width, height: (width * 9) / 16 });
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await scene(page, preset, 36, 5, 300);
      await page.reload();
      await page.locator("canvas.scene-3d").waitFor();
      await expect(page.getByRole("combobox", { name: "Graphics" })).toHaveValue(preset);

      await page.waitForFunction(() => "__cabin3d" in window);
      const measure = await page.evaluate(async () => {
        const canvas = document.querySelector<HTMLCanvasElement>("canvas.scene-3d");
        const gl = canvas?.getContext("webgl2");
        if (!gl) throw Error("Missing WebGL");
        const ext = gl.getExtension("WEBGL_debug_renderer_info");
        const renderer = ext
          ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
          : gl.getParameter(gl.RENDERER);
        const frame = () => new Promise<number>((resolve) => requestAnimationFrame(resolve));
        await frame();
        const readyMs = await frame();
        const camera = (window as unknown as { __cabin3d: { setCamera(f: { yaw: number }): void } })
          .__cabin3d;
        const intervals: number[] = [];
        let last = readyMs;
        while (last - readyMs < 12000) {
          camera.setCamera({ yaw: (last - readyMs) / 2000 });
          const now = await frame();
          if (last - readyMs >= 2000) intervals.push(now - last);
          last = now;
        }
        intervals.sort((a, b) => a - b);
        return {
          renderer,
          buffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
          readyMs,
          frames: intervals.length,
          fps: (1000 * intervals.length) / intervals.reduce((sum, ms) => sum + ms, 0),
          medianMs: intervals[Math.floor(intervals.length / 2)],
          p95Ms: intervals[Math.ceil(intervals.length * 0.95) - 1],
          worstMs: intervals.at(-1),
          below30: intervals.filter((t) => t > 1000 / 30).length,
        };
      });
      const privateBytes =
        process.platform === "win32" && browser.browserType().name() === "firefox"
          ? Number(
              execFileSync(
                "powershell.exe",
                [
                  "-NoProfile",
                  "-Command",
                  "(Get-Process firefox | Where-Object { $_.Path -eq $env:CABIN_FIREFOX } | Measure-Object PrivateMemorySize64 -Sum).Sum",
                ],
                {
                  timeout: 30000,
                  env: { ...process.env, CABIN_FIREFOX: browser.browserType().executablePath() },
                },
              )
                .toString()
                .trim(),
            )
          : null;
      if (privateBytes !== null) expect(privateBytes).toBeGreaterThan(0);
      const result = { preset, width, browser: browser.version(), ...measure, privateBytes };
      console.log(JSON.stringify(result));
      await info.attach("metrics", {
        body: JSON.stringify(result, null, 2),
        contentType: "application/json",
      });
      expect(measure.frames).toBeGreaterThan(0);
    });
  }
}
