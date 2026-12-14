import { defineConfig } from "@playwright/test";
const port = Number(process.env.CABIN_TEST_PORT ?? 43188);
const baseURL = `http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  // CI runners have four cores and no GPU, so Chromium draws WebGL in software and one
  // test can use them all. Four browsers there starve each other (a 12 s test took 90 s);
  // CI runs two per runner and spreads the suite over shards instead (verify.yml).
  // Locally, scale with the machine: on a 20-thread desktop, 10 workers ran the suite in
  // 8.3 min against 12.4 min for 4.
  workers: process.env.CI ? 2 : "50%",
  maxFailures: process.env.CI ? 1 : 0,
  // Timeouts are a backstop for hangs, not a speed target. CI runners run tests about three
  // times slower than a desktop, so give them generous room.
  timeout: process.env.CI ? 300_000 : 120_000,
  expect: { timeout: process.env.CI ? 30_000 : 10_000 },
  use: {
    baseURL,
    viewport: { width: 1440, height: 980 },
    trace: "retain-on-failure",
    // Without a GPU, Chromium draws WebGL on the CPU, and every animated frame (falling
    // trees, smoke, rising labels) costs CPU that parallel tests compete for. Tests assert
    // DOM and scene state, so they run still; tests of the animations opt back in.
    reducedMotion: "reduce",
  },
  webServer: {
    command: "node scripts/game.mjs --serve",
    url: baseURL,
    env: { CABIN_PORT: String(port) },
    timeout: 120_000,
  },
});
