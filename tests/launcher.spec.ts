import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "@playwright/test";

test("launcher reuses matching packages and retries incomplete or changed installs", () => {
  const cwd = test.info().outputPath("project with spaces");
  mkdirSync(cwd, { recursive: true });
  const write = (name: string, data: unknown) =>
    writeFileSync(resolve(cwd, name), JSON.stringify(data));
  const npm = resolve(cwd, "npm.cjs");
  // A failed install must stop startup and be retried next time.
  writeFileSync(npm, 'process.exit(process.argv[2] === "ci" ? 17 : 99)');
  const run = () =>
    spawnSync(process.execPath, [resolve("scripts/ensure-dependencies.mjs")], {
      cwd,
      env: { ...process.env, npm_execpath: npm },
      timeout: 30000,
    }).status;
  const root = { dependencies: { game: "1.0.0" } };
  const game = { version: "1.0.0", integrity: "original" };
  const packages = { "node_modules/game": game };
  const lock = { "": root, ...packages, "node_modules/other-platform": { optional: true } };
  write("package.json", root);
  write("package-lock.json", { packages: lock });
  expect(run()).toBe(17);
  expect(run()).toBe(17);
  mkdirSync(resolve(cwd, "node_modules/game"), { recursive: true });
  write("node_modules/.package-lock.json", { packages });
  expect(run()).toBe(17);
  write("node_modules/game/package.json", game);
  expect(run()).toBe(0);
  write("node_modules/game/package.json", { version: "0.1.0" });
  expect(run()).toBe(17);
  write("node_modules/game/package.json", game);
  write("package.json", { dependencies: { game: "2.0.0" } });
  expect(run()).toBe(17);
  write("package.json", root);
  game.integrity = "changed";
  write("package-lock.json", { packages: lock });
  expect(run()).toBe(17);
});
