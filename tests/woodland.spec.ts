import { expect, type Page, test } from "@playwright/test";
import { at, objects, screenAt, setCamera, tile } from "./controls";

const woodland = (page: Page) =>
  page.evaluate(() =>
    (
      window as unknown as {
        __cabin3d: { woodland(): { oaks: string[]; bank: boolean; grass: boolean } };
      }
    ).__cabin3d.woodland(),
  );

test("the woodland preview repeats the same grove and its trees select their own plots", async ({
  page,
}) => {
  await page.goto("/?prototype=art");
  await expect.poll(async () => (await woodland(page)).bank).toBe(true);
  const sample = await woodland(page);
  expect(sample.grass).toBe(true);
  expect(sample.oaks.length).toBeGreaterThan(1);
  const shown = await objects(page);
  for (const code of sample.oaks)
    expect(shown.some((s) => s.startsWith(`${code} tree`))).toBe(true);
  await page.reload();
  await expect.poll(() => woodland(page)).toEqual(sample);
  const code = sample.oaks.includes("K10") ? "K10" : sample.oaks[0];
  const point = at(code),
    x = point.x + 0.5,
    z = point.y + 0.5;
  await setCamera(page, { x, z, pitch: 0.57, yaw: 0.1, distance: 4 });
  const hit = await screenAt(page, x, 0.55, z);
  await page.mouse.click(hit.x, hit.y);
  await expect(tile(page, code)).toHaveAttribute("aria-pressed", "true");
});

test("an unavailable atlas leaves ordinary play and the preview usable", async ({ page }) => {
  let requested = 0;
  await page.route(/\/art\/woodland-[^/]+\.jpg$/, (route) => {
    requested++;
    return route.abort();
  });
  const original = { oaks: [], bank: false, grass: false };
  await page.goto("/");
  await expect.poll(() => woodland(page)).toEqual(original);
  await expect(page.getByRole("button", { name: "Retry artwork" })).toBeVisible();
  expect(requested).toBe(1);
  await page.goto("/?prototype=art");
  await expect.poll(() => requested).toBe(2);
  await expect.poll(() => woodland(page)).toEqual(original);
  expect((await objects(page)).some((s) => s.includes(" tree"))).toBe(true);
});

test("ground cover repeats after reload and does not intercept a plot click", async ({ page }) => {
  await page.goto("/");
  const cover = () =>
    page.evaluate(() => {
      const { woodlandGround, stones, firstStone } = (
        window as unknown as {
          __cabin3d: {
            detail(): { woodlandGround: boolean; stones: number; firstStone: number[] };
          };
        }
      ).__cabin3d.detail();
      return { woodlandGround, stones, firstStone };
    });
  await expect.poll(async () => (await cover()).woodlandGround).toBe(true);
  const before = await cover();
  expect(before.stones).toBeGreaterThan(50);
  expect(before.firstStone).toHaveLength(16);
  await page.reload();
  await expect.poll(cover).toEqual(before);
  const point = await screenAt(page, 10.5, 0, 3.5);
  await page.mouse.click(point.x, point.y);
  await expect(tile(page, "P9")).toHaveAttribute("aria-pressed", "true");
});
