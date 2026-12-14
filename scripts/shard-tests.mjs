#!/usr/bin/env node
// Splits the Playwright suite into CI shards of about equal running time.
//
// Playwright's own --shard splits by test count, but tests here differ in length by a factor
// of fifty, so one shard ran twice as long as another. This script lists the suite, weighs
// each test by its recorded CI duration in tests/shard-timings.json, and deals the tests out
// longest first to whichever shard has the least work so far.
//
//   node scripts/shard-tests.mjs <shard> <total> <out-file>
//     Writes the test list for shard <shard> of <total>, for `playwright test --test-list`.
//   node scripts/shard-tests.mjs --update <report.json>...
//     Rewrites the timings from Playwright JSON reports, such as the CI shard artifacts.
//
// Tests without a recorded time, such as new ones, count as the median test. Without a
// timings file every test weighs the same, which splits by count like --shard.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const timingsFile = fileURLToPath(new URL("../tests/shard-timings.json", import.meta.url));

/** Each test as `file › describe › title`, the form --test-list reads, with its spec. */
function* specs(report) {
  function* walk(suite, titles) {
    for (const spec of suite.specs ?? []) yield [[...titles, spec.title].join(" › "), spec];
    for (const child of suite.suites ?? []) yield* walk(child, [...titles, child.title]);
  }
  for (const suite of report.suites) yield* walk(suite, [suite.file]);
}

function update(reports) {
  const timings = {};
  for (const file of reports)
    for (const [id, spec] of specs(JSON.parse(readFileSync(file, "utf8")))) {
      const ms = spec.tests.flatMap((t) => t.results).reduce((sum, r) => sum + r.duration, 0);
      if (ms) timings[id] = Math.round(ms / 100) / 10;
    }
  const sorted = Object.fromEntries(Object.entries(timings).sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(timingsFile, `${JSON.stringify(sorted, null, 2)}\n`);
  console.log(`Recorded ${Object.keys(sorted).length} test durations in ${timingsFile}`);
}

function shard(index, total, out) {
  const cli = fileURLToPath(new URL("../node_modules/@playwright/test/cli.js", import.meta.url));
  const listed = execFileSync(process.execPath, [cli, "test", "--list", "--reporter=json"], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  const ids = [...specs(JSON.parse(listed))].map(([id]) => id);
  const timings = existsSync(timingsFile) ? JSON.parse(readFileSync(timingsFile, "utf8")) : {};
  const known = Object.values(timings).sort((a, b) => a - b);
  const median = known[Math.floor(known.length / 2)] ?? 1;
  const weighed = ids
    .map((id) => ({ id, seconds: timings[id] ?? median }))
    .sort((a, b) => b.seconds - a.seconds || (a.id < b.id ? -1 : 1));
  const shards = Array.from({ length: total }, () => ({ seconds: 0, ids: [] }));
  for (const test of weighed) {
    const lightest = shards.reduce((min, s) => (s.seconds < min.seconds ? s : min));
    lightest.seconds += test.seconds;
    lightest.ids.push(test.id);
  }
  writeFileSync(out, `${shards[index - 1].ids.join("\n")}\n`);
  const plan = shards.map((s, i) => `${i + 1}: ${s.ids.length} tests, ${Math.round(s.seconds)} s`);
  console.log(`Shard ${index} of ${total} → ${out}\nTest seconds per shard · ${plan.join(" · ")}`);
}

const [first, ...rest] = process.argv.slice(2);
if (first === "--update" && rest.length) update(rest);
else {
  const [index, total] = [Number(first), Number(rest[0])];
  if (
    !(Number.isInteger(index) && Number.isInteger(total) && index >= 1 && index <= total && rest[1])
  )
    throw Error("Usage: shard-tests.mjs <shard> <total> <out-file> | --update <report.json>...");
  shard(index, total, rest[1]);
}
