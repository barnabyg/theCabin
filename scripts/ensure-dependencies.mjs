import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";

function read(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function installed() {
  const manifest = read("package.json");
  const locked = read("package-lock.json").packages;
  for (const group of ["dependencies", "devDependencies", "optionalDependencies"]) {
    if (!isDeepStrictEqual(manifest[group], locked[""][group])) return false;
  }

  try {
    // npm records the actual platform-specific subset in its installation lock.
    const current = read("node_modules/.package-lock.json").packages;
    for (const [path, expected] of Object.entries(locked)) {
      if (!path || (expected.optional && !current[path])) continue;
      const actual = current[path];
      if (
        !actual ||
        actual.version !== expected.version ||
        actual.integrity !== expected.integrity ||
        actual.resolved !== expected.resolved ||
        read(`${path}/package.json`).version !== expected.version
      )
        return false;
    }
    return Object.keys(current).every((path) => Object.hasOwn(locked, path));
  } catch (error) {
    if (error.code === "ENOENT" || error instanceof SyntaxError || error instanceof TypeError)
      return false;
    throw error;
  }
}

if (!installed()) {
  console.log("Installing locked dependencies...");
  const result = spawnSync(process.execPath, [process.env.npm_execpath, "ci"], {
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
