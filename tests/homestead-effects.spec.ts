import { expect, test } from "@playwright/test";
import * as THREE from "three";
import { light } from "../src/daylight";
import { startLight } from "../src/scene3d-light";
import { plainLook } from "../src/scene3d-look";
import { pausedClock, walkTo, setCamera } from "./controls";

test("dusk eases, dawn resets the sun in darkness and reduced motion settles immediately", () => {
  const sky = startLight(new THREE.Scene(), plainLook);
  const day = light(300, 600, "day"),
    night = light(0, 600, "dark");
  sky.follow(day, false);
  sky.follow(night, false);
  sky.animate(0.4, false);
  expect(sky.dusk()).toBeGreaterThan(0);
  expect(sky.dusk()).toBeLessThan(1);
  sky.animate(1, false);
  sky.follow(light(600, 600, "dawn"), false);
  sky.animate(0.2, false);
  expect(sky.dusk()).toBe(1);
  sky.animate(0.4, false);
  expect(sky.dusk()).toBeLessThan(1);
  sky.follow(day, true);
  expect(sky.dusk()).toBe(0);
  expect(sky.animate(0.1, true)).toBe(false);
});

test("walking leaves temporary impressions even with reduced motion", async ({ page }, info) => {
  await pausedClock(page);
  await page.goto("/");
  await page.clock.runFor(200);
  const look = () =>
    page.evaluate(() =>
      (
        window as unknown as { __cabin3d: { look(): { tracks: number; oldest: number } } }
      ).__cabin3d.look(),
    );
  expect((await look()).tracks).toBe(0);
  await walkTo(page, "M11");
  await page.clock.runFor(250);
  expect((await look()).tracks).toBeGreaterThan(1);
  if (process.env.CABIN_TRACK_REVIEW) {
    for (const [yaw, distance] of [
      [0.3, 2],
      [1.6, 8],
    ]) {
      await setCamera(page, { x: 7, z: 5.57, y: 0.1, yaw, pitch: 0.85, distance });
      await page.clock.runFor(800);
      await page
        .locator("canvas.scene-3d")
        .screenshot({ path: info.outputPath(`tracks-${distance}.jpg`) });
    }
  }
  await page.clock.fastForward(30000);
  await page.clock.runFor(100);
  expect((await look()).oldest).toBeGreaterThan(24);
  await page.clock.fastForward(181000);
  await page.clock.runFor(100);
  expect((await look()).tracks).toBe(0);
});
