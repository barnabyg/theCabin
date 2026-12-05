import { expect, test } from "@playwright/test";
import { Box3 } from "three";
import { settlerRig } from "../src/scene3d-models";
import { action, pausedClock, walkTo, setCamera } from "./controls";

test("tools follow a stroke, reach working height and leave on interruption", () => {
  const rig = settlerRig();
  for (const pose of ["chop", "split", "mine", "dig", "build", "garden", "water"] as const) {
    const tool = rig.root.getObjectByName(`${pose} tool`);
    if (!tool) throw Error(pose);
    const bounds = () => {
      rig.root.updateMatrixWorld(true);
      return new Box3().setFromObject(tool, true);
    };
    rig.pose(pose, 0, 0, 0);
    expect(tool.visible).toBe(true);
    const contact = bounds();
    expect(contact.max.z, pose).toBeGreaterThan(0.25);
    expect(contact.min.y).toBeGreaterThan(-0.06);
    if (pose === "dig" || pose === "garden") expect(contact.min.y).toBeLessThan(0.03);
    rig.pose(pose, 0.33, 0, 0);
    expect(bounds().min.y).toBeGreaterThan(contact.min.y);
    rig.pose("walk", 0, 1, 0.01);
    expect(tool.visible).toBe(false);
  }
});

test("bucking replaces felling and reduced motion cancels the stroke", async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await pausedClock(page);
  await page.goto("/");
  await page.clock.runFor(100);
  await walkTo(page, "I9");
  await page.clock.runFor(3000);
  const detail = () =>
    page.evaluate(() =>
      (
        window as unknown as {
          __cabin3d: { detail(): { pose: string; figure: { x: number; z: number } } };
        }
      ).__cabin3d.detail(),
    );
  await action(page, /^Fell tree/);
  await page.clock.runFor(160);
  expect((await detail()).pose).toBe("chop");
  await action(page, /^Limb and buck 2 logs/);
  await page.clock.runFor(180);
  expect((await detail()).pose).toBe("split");
  if (process.env.CABIN_LABOUR_REVIEW) {
    const { x, z } = (await detail()).figure;
    await page.getByRole("button", { name: "Hide panels" }).click();
    for (const yaw of [1.7, 2.4])
      for (const distance of [1.5, 10]) {
        await setCamera(page, { x, z, y: 0.32, yaw, pitch: 0.58, distance });
        await page.clock.runFor(110);
        // Finish queued software WebGL frames before capturing the paused stroke.
        await page
          .locator("canvas.scene-3d")
          .evaluate((canvas) => (canvas as HTMLCanvasElement).getContext("webgl2")?.finish());
        await page.locator("canvas.scene-3d").screenshot();
        await page
          .locator("canvas.scene-3d")
          .screenshot({ path: info.outputPath(`buck-${yaw}-${distance}.jpg`) });
      }
  }
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.clock.runFor(100);
  expect((await detail()).pose).toBe("idle");
});
