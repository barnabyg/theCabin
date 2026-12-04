import { expect, type Page, test } from "@playwright/test";
import {
  action,
  walkTo,
  rewriteHomestead,
  at,
  objects,
  screenAt,
  setCamera,
  tile,
} from "./controls";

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

const timber = (page: Page, code: string) =>
  page.evaluate(
    (code) =>
      (
        window as unknown as {
          __cabin3d: {
            timber(code: string): { species: string; stage: string; leaves?: boolean } | null;
          };
        }
      ).__cabin3d.timber(code),
    code,
  );

test("a woodlot oak keeps its species through saved felling, bucking and clearing", async ({
  page,
}) => {
  await page.goto("/?rules=quick");
  await expect
    .poll(() => timber(page, "P6"))
    .toMatchObject({ species: "oak", stage: "Tree", leaves: true });
  await expect.poll(() => timber(page, "I9")).toMatchObject({ species: "pine", stage: "Tree" });
  const capture = async (stage: string) => {
    if (!process.env.CABIN_LANDSCAPE_REVIEW) return;
    await setCamera(page, { x: 10.5, z: 0.5, pitch: 0.74, yaw: 0.42, distance: 3.3 });
    await page.screenshot({ path: `.playwright/tree-${stage}.jpg`, quality: 90 });
  };
  await capture("standing");
  await walkTo(page, "P6");
  for (const [job, stage] of [
    [/^Fell tree/, "Felled"],
    [/^Limb and buck 2 logs/, "Stump"],
  ] as const) {
    await action(page, job);
    await action(page, /^Save First winter/);
    await page.reload();
    await expect.poll(() => timber(page, "P6")).toMatchObject({ species: "oak", stage });
    if (process.env.CABIN_LANDSCAPE_REVIEW) await walkTo(page, "P7");
    await capture(stage);
    if (process.env.CABIN_LANDSCAPE_REVIEW) await walkTo(page, "P6");
  }
  await action(page, /^Work until done · Clear stump/);
  await expect(page.locator("#message")).toHaveText("Clear stump done.");
  await expect.poll(() => timber(page, "P6")).toBeNull();
  await action(page, /^Save First winter/);
  await page.reload();
  await expect.poll(async () => (await timber(page, "I9"))?.species).toBe("pine");
  expect(await timber(page, "P6")).toBeNull();
  if (process.env.CABIN_LANDSCAPE_REVIEW) await walkTo(page, "P7");
  await capture("cleared");
});
test("winter strips oak leaves and keeps pine timber", async ({ page }) => {
  await page.goto("/");
  await rewriteHomestead(page, (home) => {
    home.spring.day = 52;
    home.daylight = 300;
  });
  await expect
    .poll(() => timber(page, "P6"))
    .toMatchObject({ species: "oak", stage: "Tree", leaves: false });
  expect(await timber(page, "I9")).toMatchObject({ species: "pine", stage: "Tree" });
  if (process.env.CABIN_LANDSCAPE_REVIEW) {
    await setCamera(page, { x: 10.5, z: 0.5, pitch: 0.55, yaw: -0.65, distance: 4 });
    await page.screenshot({ path: ".playwright/tree-winter.jpg", quality: 90 });
  }
});
