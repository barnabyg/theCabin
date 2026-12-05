import { expect, test } from "@playwright/test";
import { type Outbuilding, planFor } from "../src/outbuilding";
import { siteModel3d } from "../src/scene3d-models";
import { tent3d } from "../src/scene3d-shelters";
import {
  action,
  at,
  clickTile,
  objects,
  plotAt,
  rewriteHomestead,
  setCamera,
  standAt,
  startFromSave,
  walkTo,
} from "./controls";
import { day, setDay, finishedPantry, finishedWoodpile } from "./winter-route";

test("shelters fit one plot and reflect labour and stored supplies", () => {
  const shape = (site: Outbuilding) => siteModel3d(site, 0, 0, 11).raw;
  const models = [tent3d(0, 0).raw];
  for (const kind of ["Well", "Covered woodpile", "Pantry"] as const) {
    const plan = planFor(kind, "realistic");
    const site: Outbuilding = {
      kind,
      rules: "realistic",
      complete: false,
      delivered: 0,
      stored: 0,
    };
    const stakes = shape(site);
    site.delivered = plan.amount;
    const delivered = shape(site);
    expect(delivered.length).toBeGreaterThan(stakes.length);
    const partial = shape({ ...site, worked: Math.floor(plan.minutes / 2) });
    expect(partial).not.toEqual(delivered);
    site.complete = true;
    const done = shape(site);
    expect(done.length).toBeGreaterThan(partial.length);
    models.push(stakes, delivered, partial, done);
    if (site.kind !== "Well") {
      const stocked = shape({ ...site, stored: 12 });
      expect(stocked.length).toBeGreaterThan(done.length);
      models.push(stocked);
    }
    if (site.kind === "Pantry")
      expect(shape({ ...site, water: 1 }).length).toBeGreaterThan(done.length);
  }
  for (const faces of models)
    for (const { vertices } of faces)
      for (const v of vertices) {
        if (!v.every(Number.isFinite) || Math.abs(v[0]) > 0.5 || Math.abs(v[2]) > 0.5)
          throw Error(`Invalid shelter vertex ${v}`);
      }
});

test("storing drinking water updates an existing pantry and survives a return visit", async ({
  page,
}) => {
  await startFromSave(page, (h) => {
    finishedPantry(h);
    standAt(h, "K11");
    h.load.water = 1;
  });
  await action(page, /^Store drinking water/);
  const check = () =>
    expect.poll(() => objects(page)).toContain("K11 pantry built, 1 stored water");
  await check();
  await walkTo(page, "L11");
  await action(page, /^Save First winter/);
  await page.reload();
  await walkTo(page, "K11");
  await check();
});

test("resume a partly roofed rack, store fuel and withdraw it after reload", async ({ page }) => {
  await startFromSave(page, (h) => {
    finishedWoodpile(h);
    standAt(h, "M11");
    h.load.firewood = 1;
    const site = plotAt(h, "M11").site;
    if (!site) throw Error("Missing rack");
    Object.assign(site, { complete: false, worked: 450 });
  });
  await expect
    .poll(() => objects(page))
    .toContain("M11 covered woodpile blueprint 3, 450 minutes worked");
  await action(page, /^Build covered woodpile · Finish/);
  await action(page, /^Store firewood/);
  await walkTo(page, "L11");
  await action(page, /^Save First winter/);
  await page.reload();
  await walkTo(page, "M11");
  await expect.poll(() => objects(page)).toContain("M11 covered woodpile built stored 1");
  await action(page, /^Withdraw 1 firewood/);
  await expect.poll(() => objects(page)).toContain("M11 covered woodpile built");
});

test("a reloaded well can be selected from the side and used", async ({ page }) => {
  await startFromSave(page, (h) => {
    plotAt(h, "M11").site = { kind: "Well", rules: "realistic", delivered: 4, complete: true };
  });
  await setCamera(page, { x: 7.5, z: 5.5, yaw: 1.05, pitch: 0.8, distance: 5 });
  await clickTile(page, "M11");
  await expect(page.locator("#tile-title")).toHaveAttribute("data-tile", "M11");
  await action(page, /^Walk here/);
  await action(page, /^Fill watering can at well/);
  await expect(page.locator("#load")).toContainText("Watering can · 1 measure");
});

if (process.env.CABIN_SHELTER_REVIEW === "edge")
  test.use({
    channel: "msedge",
    launchOptions: { args: ["--enable-gpu", "--force-high-performance-gpu"] },
  });
if (process.env.CABIN_SHELTER_REVIEW)
  test.describe("Shelter captures", () => {
    test.use({ reducedMotion: "no-preference" });
    test("review shelter construction, light and access", async ({ page }, info) => {
      test.setTimeout(360000);
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      await startFromSave(page, (h) => {
        h.daylight = 330;
        finishedPantry(h, "K11", 3, 2);
        finishedWoodpile(h, "M11", 10);
        plotAt(h, "N11").site = { kind: "Well", rules: "realistic", delivered: 4, complete: true };
        h.tent = { pitched: at("L11") };
        plotAt(h, "L11").stock.food = 0;
        standAt(h, "P11");
      });
      const canvas = page.locator("canvas.scene-3d");
      const hide = page.getByRole("button", { name: "Hide panels" });
      const shoot = async (name: string, x: number, yaw: number, distance: number) => {
        if (await hide.isVisible()) await hide.click();
        await setCamera(page, { x, z: 5.5, yaw, pitch: 0.56, distance });
        await canvas.screenshot({ path: info.outputPath(`${name}.jpg`), quality: 88 });
      };
      for (const light of ["day", "dusk"]) {
        if (light === "dusk")
          await rewriteHomestead(page, (h) => {
            h.daylight = 15;
          });
        for (const yaw of [0, 1.05]) {
          await shoot(`${light}-${yaw}`, 7, yaw, 11);
          for (const [i, name] of ["pantry", "tent", "rack", "well"].entries())
            await shoot(`${light}-${name}-${yaw}`, 5.5 + i, yaw, 3);
        }
        await action(page, /^Show panels/);
        console.log(
          light,
          await page.evaluate(async () => {
            const gl = document
              .querySelector<HTMLCanvasElement>("canvas.scene-3d")
              ?.getContext("webgl2");
            if (!gl) throw Error("No WebGL2");
            const gpu = gl.getParameter(
              gl.getExtension("WEBGL_debug_renderer_info")?.UNMASKED_RENDERER_WEBGL ?? 0,
            );
            const scene = (
              window as unknown as {
                __cabin3d: { setCamera(f: { yaw: number; distance: number; x: number }): void };
              }
            ).__cabin3d;
            const t: number[] = [];
            for (let i = -30; i <= 180; i++) {
              scene.setCamera({ x: 7, distance: 9, yaw: i / 100 });
              const now = await new Promise<number>((resolve) => requestAnimationFrame(resolve));
              if (i >= 0) t.push(now);
            }
            const frames = t
              .slice(1)
              .map((n, i) => n - t[i])
              .sort((a, b) => a - b);
            return {
              gpu,
              loadMs: performance.getEntriesByType("navigation")[0].duration,
              medianMs: frames[89],
              p95Ms: frames[170],
              fps: 180000 / (t[180] - t[0]),
            };
          }),
        );
      }
      await rewriteHomestead(page, (h) => {
        h.daylight = 330;
        for (const [code, worked] of [
          ["K11", 590],
          ["M11", 385],
          ["N11", 790],
        ] as const) {
          const site = plotAt(h, code).site;
          if (!site) throw Error(`Missing ${code}`);
          site.complete = false;
          site.worked = worked;
          if ("stored" in site) site.stored = 0;
          if ("water" in site) site.water = 0;
        }
      });
      await shoot("partial", 7, 0.22, 6);
      await action(page, /^Show panels/);
      await rewriteHomestead(page, (h) => {
        setDay(h, day.winter);
        plotAt(h, "M11").site = null;
      });
      await shoot("winter-tent", 6.5, 1.32, 3);
      expect(errors).toEqual([]);
    });
  });
