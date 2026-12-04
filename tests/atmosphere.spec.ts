import { expect, test, type Page } from "@playwright/test";
import { setCamera } from "./controls";

async function atmosphere(page: Page) {
  return page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    return (
      window as unknown as {
        __cabin3d: {
          look(): {
            light: {
              environment: boolean;
              exposure: number;
              fogNear: number;
              fogFar: number;
              sunEast: number;
              sky: string;
              sun: number;
            };
          };
        };
      }
    ).__cabin3d.look().light;
  });
}
test("the preview follows sunrise, noon and dusk and keeps distant plots clear", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto("/?prototype=art&time=sunrise&shot=Bank");
  await page.getByLabel("Graphics").selectOption("Medium");
  const dawn = await atmosphere(page);
  expect(dawn.environment).toBe(false);
  expect(dawn.sunEast).toBeGreaterThan(0);
  await page.getByLabel("Graphics").selectOption("High");
  await expect.poll(async () => (await atmosphere(page)).environment).toBe(true);
  await page.getByRole("link", { name: "Noon" }).click();
  await expect(page.getByLabel("Preview viewpoint")).toHaveValue("Bank");
  const noon = await atmosphere(page);
  expect(Math.abs(noon.sunEast)).toBeLessThan(0.2);
  expect(noon.sun).toBeGreaterThan(dawn.sun);
  expect(noon.sky).not.toBe(dawn.sky);
  await setCamera(page, { distance: 50 });
  await expect.poll(async () => (await atmosphere(page)).fogNear).toBeGreaterThan(36);
  await page.getByRole("link", { name: "Dusk" }).click();
  await expect(page.getByLabel("Preview viewpoint")).toHaveValue("Bank");
  const dusk = await atmosphere(page);
  expect(dusk.sunEast).toBeLessThan(0);
  expect(dusk.exposure).toBeGreaterThan(noon.exposure);
  expect(dusk.sun).toBeLessThan(noon.sun);
  await page.getByLabel("Graphics").selectOption("Medium");
  await expect.poll(async () => (await atmosphere(page)).environment).toBe(false);
  await page.getByRole("link", { name: "Sunrise" }).click();
  await expect(page.getByLabel("Preview viewpoint")).toHaveValue("Bank");
  expect((await atmosphere(page)).sky).toBe(dawn.sky);
  expect(errors).toEqual([]);
});

test("High keeps the clearing playable when floating-point render targets are unavailable", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const get = WebGL2RenderingContext.prototype.getExtension;
    WebGL2RenderingContext.prototype.getExtension = new Proxy(get, {
      apply(target, context, args) {
        if (String(args[0]).startsWith("EXT_color_buffer_")) return null;
        return Reflect.apply(target, context, args);
      },
    });
  });
  await page.goto("/");
  await page.getByLabel("Graphics").selectOption("High");
  expect((await atmosphere(page)).environment).toBe(false);
  await expect(page.locator('.map-label[data-text="RIVER"]')).toBeVisible();
});
if (process.env.CABIN_ATMOSPHERE_REVIEW)
  test("capture matched light and reflection views", async ({ page }) => {
    test.setTimeout(900000);
    const errors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    for (const time of ["sunrise", "noon", "dusk"]) {
      await page.goto(`/?prototype=art&time=${time}`);
      await expect(page.locator(".art-loading")).toHaveCount(1);
      await expect(page.locator(".art-loading")).toBeHidden();
      await page.getByRole("button", { name: "Hide panels" }).click();
      for (const quality of ["Medium", "High"]) {
        await page.getByLabel("Graphics").selectOption(quality);
        for (const shot of ["Overview", "Cabin", "Bank"]) {
          await page.getByLabel("Preview viewpoint").selectOption(shot);
          if (shot === "Overview")
            await expect(page.locator('.map-label[data-text="RIVER"]')).toBeVisible();
          if (shot === "Bank") await setCamera(page, { yaw: 1.1, pitch: 0.27 });
          await atmosphere(page);
          await page.screenshot({
            path: `.playwright/atmosphere-${time}-${quality}-${shot}.jpg`,
            quality: 90,
          });
        }
        console.log(time, quality, await atmosphere(page));
      }
    }
    expect(errors).toEqual([]);
  });
