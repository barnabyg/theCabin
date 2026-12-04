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

test("ordinary play skips the atlas and an unavailable preview keeps the original trees", async ({
  page,
}) => {
  let requested = 0;
  await page.route(/\/art\/woodland-[^/]+\.jpg$/, (route) => {
    requested++;
    return route.abort();
  });
  const original = { oaks: [], bank: false, grass: false };
  await page.goto("/");
  await expect.poll(() => woodland(page)).toEqual(original);
  expect(requested).toBe(0);
  await page.goto("/?prototype=art");
  await expect.poll(() => requested).toBe(1);
  await expect.poll(() => woodland(page)).toEqual(original);
  expect((await objects(page)).some((s) => s.includes(" tree"))).toBe(true);
});
