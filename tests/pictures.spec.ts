import { expect, test } from "@playwright/test";
import {
  action,
  ghost,
  hoverTile,
  plotAt,
  rewriteHomestead,
  standAt,
  startFromSave,
} from "./controls";
import { day, setDay } from "./winter-route";

if (process.env.CABIN_PICTURE_REVIEW === "edge")
  test.use({
    channel: "msedge",
    launchOptions: { args: ["--enable-gpu", "--force-high-performance-gpu"] },
  });

test("all five cards fit their silhouettes and retain keyboard names on a narrow screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await action(page, /^Build menu/);
  const bar = page.getByRole("group", { name: "Buildings" });
  for (const name of ["Cabin", "Garden", "Well", "Pantry", "Covered woodpile"]) {
    const button = bar.getByRole("button", { name, exact: true });
    await expect(button).toBeVisible();
    const picture = button.locator("canvas");
    await expect(picture).toHaveAttribute("data-drawn", "true");
    // Check the silhouette rather than exact colours, which vary by graphics driver.
    const coverage = await picture.evaluate((canvas: HTMLCanvasElement) => {
      const { width, height } = canvas;
      const pixels = canvas.getContext("2d")?.getImageData(0, 0, width, height).data;
      if (!pixels) throw Error("Missing picture");
      let left = width,
        right = 0,
        top = height,
        bottom = 0;
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++)
          if (pixels[4 * (y * width + x) + 3]) {
            left = Math.min(left, x);
            right = Math.max(right, x);
            top = Math.min(top, y);
            bottom = Math.max(bottom, y);
          }
      return {
        margin: Math.min(left, top, width - 1 - right, height - 1 - bottom),
        fill: Math.max((right - left) / width, (bottom - top) / height),
      };
    });
    expect(coverage.margin).toBeGreaterThan(3);
    expect(coverage.fill).toBeGreaterThan(0.81);
    const box = await button.boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= 390).toBe(true);
  }
  await bar.getByRole("button", { name: "Well", exact: true }).press("Enter");
  await expect(bar.getByRole("button", { name: "Well", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  if (process.env.CABIN_PICTURE_REVIEW)
    await bar.screenshot({ path: ".playwright/pictures/narrow.png" });
});

test("ground inventory and pack share decorative illustrations without losing quantities", async ({
  page,
}) => {
  await startFromSave(page, (h) => {
    standAt(h, "L11");
    Object.assign(plotAt(h, "L11").stock, {
      logs: 1,
      stone: 2,
      firewood: 3,
      water: 4,
      wateringCan: 2,
      food: 2,
      fur: 1,
    });
  });
  const icons = page.locator("#inspect .resource-picture");
  await expect(icons).toHaveCount(7);
  const urls = await icons.evaluateAll(async (images) =>
    Promise.all(
      images.map(async (node) => {
        const image = node as HTMLImageElement;
        await image.decode();
        if (image.alt !== "" || image.naturalWidth !== 96)
          throw Error("Expected a decorative inventory picture");
        return image.src;
      }),
    ),
  );
  expect(new Set(urls).size).toBe(7);
  await expect(page.locator("#inspect")).toContainText("Drinking pail · 4 drinks");
  if (process.env.CABIN_PICTURE_REVIEW)
    await page.locator("#inspect").screenshot({ path: ".playwright/pictures/resources.png" });
  await action(page, /^Pick up logs/);
  await expect(page.locator("#load")).toHaveText("1 log (1/1)");
  await expect(page.locator("#load img")).toHaveAttribute("src", urls[0]);
  await expect(icons).toHaveCount(6);
});

if (process.env.CABIN_PICTURE_REVIEW)
  test("review matching placement and card views", async ({ page }) => {
    await page.goto("/");
    const start = Date.now();
    await action(page, /^Build menu/);
    await expect(page.locator(".build-thumb[data-drawn]")).toHaveCount(5);
    console.log("Menu action and ready check (ms)", Date.now() - start);
    await page.locator("#build-bar").screenshot({ path: ".playwright/pictures/cards.png" });
    await hoverTile(page, "P10");
    await expect.poll(() => ghost(page)).toMatch(/allowed$/);
    await page.keyboard.press("r");
    await expect.poll(() => ghost(page)).toMatch(/east allowed$/);
    await page.screenshot({ path: ".playwright/pictures/allowed.jpg" });
    await hoverTile(page, "I10");
    await expect.poll(() => ghost(page)).toMatch(/blocked$/);
    await page.screenshot({ path: ".playwright/pictures/blocked.jpg" });
    console.log(
      await page.evaluate(async () => {
        const gl = document
          .querySelector<HTMLCanvasElement>("canvas.scene-3d")
          ?.getContext("webgl2");
        if (!gl) throw Error("Missing renderer");
        const ext = gl.getExtension("WEBGL_debug_renderer_info");
        const scene = (window as unknown as { __cabin3d: { setCamera(f: { yaw: number }): void } })
          .__cabin3d;
        const t: number[] = [];
        for (let i = -40; i <= 180; i++) {
          scene.setCamera({ yaw: i / 80 });
          const n = await new Promise<number>(requestAnimationFrame);
          if (i >= 0) t.push(n);
        }
        const d = t
          .slice(1)
          .map((n, i) => n - t[i])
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
    const cards = () =>
      page
        .locator(".build-thumb")
        .evaluateAll((nodes) => nodes.map((node) => (node as HTMLCanvasElement).toDataURL()));
    const autumn = await cards();
    await page.keyboard.press("Escape");
    await rewriteHomestead(page, (h) => setDay(h, day.winter, 15));
    await action(page, /^Build menu/);
    await expect(page.locator(".build-thumb[data-drawn]")).toHaveCount(5);
    expect(await cards()).toEqual(autumn);
    await hoverTile(page, "P10");
    await page.screenshot({ path: ".playwright/pictures/winter.jpg" });
  });
