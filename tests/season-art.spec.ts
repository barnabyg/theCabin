import { expect, type Page, test } from "@playwright/test";
import {
  action,
  clickTile,
  editStoredHome,
  plotAt,
  rewriteHomestead,
  selectTile,
  setCamera,
  standAt,
  tile,
} from "./controls";
import { day, finishedCabin, finishedPantry, openWinter, rest, setDay } from "./winter-route";

// B9 is a western oak. Its negative coordinates used to break leaf
// ordering and leave the woodland only partially loaded.
const westernOak = (page: Page) =>
  page.evaluate(() =>
    (
      window as unknown as { __cabin3d: { timber(code: string): { leaves?: boolean } | null } }
    ).__cabin3d.timber("B9"),
  );
const surface = (page: Page) =>
  page.evaluate(() => {
    const scene = (
      window as unknown as {
        __cabin3d: {
          look(): { ground: { snow: number; wet: number; crowns: number; leaves: string | null } };
          river: { state(): { ice: number; frozen: boolean; running: boolean } };
        };
      }
    ).__cabin3d;
    const { snow, wet, crowns, leaves } = scene.look().ground;
    const { ice, frozen, running } = scene.river.state();
    return { snow, wet, crowns, leaves, ice, frozen, running };
  });

test("autumn sheds crowns before winter and restores the same canopy on reload", async ({
  page,
}) => {
  await page.goto("/");
  await expect.poll(() => westernOak(page)).toMatchObject({ leaves: true });
  const early = await surface(page);
  await rewriteHomestead(page, (h) => setDay(h, 45));
  const late = await surface(page);
  expect(late.crowns).toBeGreaterThan(0);
  expect(late.crowns).toBeLessThan(early.crowns);
  expect(late.leaves).not.toBe(early.leaves);
  await page.reload();
  expect(await surface(page)).toEqual(late);
  await rest(page);
  expect((await surface(page)).crowns).toBeLessThan(late.crowns);
});

test("successive mornings open the river and expose paths without losing winter interactions", async ({
  page,
}) => {
  await openWinter(page, ({ market: { homestead: h } }) => {
    setDay(h, day.coldSpell);
    standAt(h, "P9");
    finishedCabin(h, 5, true);
    finishedPantry(h, "K11", 5, 3);
    plotAt(h, "M11").stock.logs = 2;
  });
  await expect.poll(() => westernOak(page)).toMatchObject({ leaves: false });
  let previous = await surface(page);
  expect(previous).toMatchObject({ snow: 1, ice: 1, frozen: true, crowns: 0 });
  await setCamera(page, { x: 7.5, z: 5.5, pitch: 1.25, yaw: 0, distance: 7 });
  await clickTile(page, "M11");
  await expect(tile(page, "M11")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#inspect")).toContainText("2 logs");
  await selectTile(page, "P9");
  for (let morning = day.coldSpell + 1; morning <= day.thaw; morning++) {
    await rest(page);
    const next = await surface(page);
    expect(next.snow).toBeLessThan(previous.snow);
    expect(next.wet).toBeGreaterThan(previous.wet);
    expect(next.ice).toBeLessThan(previous.ice);
    expect(next).toMatchObject({ frozen: false, running: false });
    if (morning === day.last) {
      await action(page, /^Save First winter/);
      await page.reload();
      expect(await surface(page)).toEqual(next);
      await page.emulateMedia({ reducedMotion: "no-preference" });
      await expect.poll(async () => (await surface(page)).running).toBe(true);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await expect.poll(async () => (await surface(page)).running).toBe(false);
    }
    previous = next;
  }
  await expect(page.getByRole("heading", { name: "Spring thaw" })).toBeVisible();
});

if (process.env.CABIN_SEASON_REVIEW) {
  if (process.env.CABIN_SEASON_REVIEW === "edge")
    test.use({
      channel: "msedge",
      launchOptions: { args: ["--enable-gpu", "--force-high-performance-gpu"] },
    });
  test.describe("matched seasonal views", () => {
    test("compare the clearing, roof, oak and water across the year", async ({ page }, info) => {
      test.setTimeout(600000);
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => {
        if (m.type() === "error" || m.text().includes("Could not load woodland"))
          errors.push(m.text());
      });
      await page.goto("/");
      await action(page, /^Save First winter/);
      for (const date of [1, 45, day.winter, day.coldSpell + 1, day.last, day.thaw]) {
        for (const light of [300, 15]) {
          await editStoredHome(page, (h) => {
            setDay(h, date, light);
            finishedCabin(h);
            finishedPantry(h, "K11", 3, 2);
            plotAt(h, "M11").stock.logs = 2;
            plotAt(h, "N11").stock.food = 2;
          });
          await page.reload();
          await expect.poll(() => westernOak(page)).not.toBeNull();
          const hide = page.getByRole("button", { name: "Hide panels" });
          if (await hide.isVisible()) await hide.click();
          const canvas = page.locator("canvas.scene-3d");
          for (const [name, x, z, yaw, distance] of [
            ["clearing", 9, 4.8, 0, 15],
            ["roof", 11.5, 4.3, 1.1, 5],
            ["river", 8, 11, -0.45, 7],
            ["oak", 10.5, 0.5, 0.4, 4],
          ] as const) {
            await setCamera(page, { x, z, yaw, distance, pitch: 0.82 });
            await canvas.screenshot({
              path: info.outputPath(`${date}-${light}-${name}.jpg`),
              quality: 89,
            });
          }
          if (date === day.last && light === 300) {
            const before = await surface(page);
            await page.reload();
            await expect.poll(() => westernOak(page)).not.toBeNull();
            if (await hide.isVisible()) await hide.click();
            expect(await surface(page)).toEqual(before);
            await setCamera(page, { x: 9, z: 4.8, yaw: 0, distance: 15, pitch: 0.82 });
            await canvas.screenshot({ path: info.outputPath("reloaded.jpg"), quality: 89 });
          }
          if (light === 300) {
            await setCamera(page, { x: 9, z: 4.8, yaw: 0, distance: 15, pitch: 0.82 });
            console.log(
              date,
              await page.evaluate(async () => {
                const gl = document
                  .querySelector<HTMLCanvasElement>("canvas.scene-3d")
                  ?.getContext("webgl2");
                if (!gl) throw Error("WebGL unavailable");
                const ext = gl.getExtension("WEBGL_debug_renderer_info");
                const scene = (
                  window as unknown as { __cabin3d: { setCamera(f: { yaw: number }): void } }
                ).__cabin3d;
                const times: number[] = [];
                for (let i = -30; i <= 180; i++) {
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
                  load: performance.getEntriesByType("navigation")[0].duration,
                  fps: 180000 / (times[180] - times[0]),
                  median: frames[89],
                  p95: frames[170],
                };
              }),
            );
          }
        }
      }
      expect(errors).toEqual([]);
    });
  });
}
