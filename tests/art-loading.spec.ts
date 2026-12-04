import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { test, expect } from "@playwright/test";

test("slow and failed artwork can recover without replacing the game or successful assets", async ({
  page,
}) => {
  const counts = new Map<string, number>();
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\/art\/(log|woodland|homestead)-/, async (route) => {
    const name = route.request().url().split("/").pop()?.split("-")[0] ?? "";
    const count = (counts.get(name) ?? 0) + 1;
    counts.set(name, count);
    if (count === 1 && name !== "woodland") {
      await gate;
      await route.abort();
    } else await route.continue();
  });
  await page.goto("/?prototype=art", { waitUntil: "domcontentloaded" });
  const panel = page.locator(".art-loading");
  try {
    await expect(panel).toContainText("Loading");
  } finally {
    release();
  }
  await expect(panel).toContainText(/Using simpler artwork for (logs, homestead|homestead, logs)/);
  const view = page.getByLabel("Preview viewpoint");
  await view.selectOption("Logs");
  await page.getByRole("button", { name: "Retry artwork" }).click();
  await expect(panel).toBeHidden();
  await expect(view).toHaveValue("Logs");
  expect(Object.fromEntries(counts)).toEqual({ log: 2, homestead: 2, woodland: 1 });
});

if (process.env.CABIN_LOAD_REVIEW)
  test("measure artwork transfer and repeated views", async ({ page }) => {
    test.setTimeout(600000);
    // Serve the packaged files with a realistic cache policy for hashed assets.
    const server = createServer(async (req, res) => {
      const path = new URL(req.url ?? "/", "http://localhost").pathname;
      if (!/^\/(index\.html|main\.js|styles\.css|art\/[\w.-]+)?$/.test(path)) {
        res.writeHead(404).end();
        return;
      }
      try {
        const bytes = await readFile(`dist${path === "/" ? "/index.html" : path}`);
        if (path.startsWith("/art/")) res.setHeader("Cache-Control", "public, max-age=3600");
        if (path.endsWith(".css")) res.setHeader("Content-Type", "text/css");
        if (path.endsWith(".js")) res.setHeader("Content-Type", "text/javascript");
        res.end(bytes);
      } catch {
        res.writeHead(404).end();
      }
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      const address = server.address();
      if (!address || typeof address === "string") throw Error("Missing review port");
      for (const visit of ["cold", "warm"]) {
        await page.goto(`http://127.0.0.1:${address.port}/?prototype=art`);
        await expect(page.locator(".art-loading")).toHaveCount(1);
        await expect(page.locator(".art-loading")).toBeHidden();
        console.log(
          visit,
          await page.evaluate(() => ({
            readyMs: performance.now(),
            assets: (performance.getEntriesByType("resource") as PerformanceResourceTiming[])
              .filter((r) => /\.(jpg|glb)$/.test(r.name))
              .map((r) => [r.name.split("/").pop(), r.transferSize, r.encodedBodySize]),
          })),
        );
      }
      const session = await page.context().newCDPSession(page);
      for (let round = 0; round < 4; round++) {
        for (const shot of ["Overview", "Cabin", "Woodland", "Logs"]) {
          await page.getByLabel("Preview viewpoint").selectOption(shot);
          await page.evaluate(
            () =>
              new Promise<void>((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
              ),
          );
          if (round === 0) await page.screenshot({ path: `.playwright/load-${shot}.jpg` });
        }
        await session.send("HeapProfiler.collectGarbage");
        console.log(
          round,
          await session.send("Runtime.getHeapUsage"),
          await page.evaluate(() =>
            (window as unknown as { __cabin3d: { resources(): unknown } }).__cabin3d.resources(),
          ),
        );
      }
    } finally {
      server.close();
      server.closeAllConnections();
    }
  });
