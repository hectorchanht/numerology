// Seam: web's pretest type-checks lib/ against the workspace packages' dist/ typings. A fresh
// clone (no dist/) or a stale local build (dist/ older than the package source) failed that tsc
// for reasons unrelated to the code under test. pretest therefore rebuilds every workspace
// package lib/ imports before tsc; this fails if that build step is dropped or one is missed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const web = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const lib = new URL("../lib/", import.meta.url);

test("pretest: builds the workspace packages before tsc", () => {
  const pre = web.scripts.pretest;
  const build = pre.indexOf("npm run build -w ");
  const tsc = pre.indexOf("tsc -p tsconfig.test.json");
  assert.ok(build >= 0, `pretest has no workspace build step: ${pre}`);
  assert.ok(tsc > build, `pretest must build before tsc: ${pre}`);
});

test("pretest: every workspace package imported by lib/ is in the build step", () => {
  const imported = new Set();
  for (const f of readdirSync(lib)) {
    if (!/\.tsx?$/.test(f)) continue;
    const src = readFileSync(new URL(f, lib), "utf8");
    for (const m of src.matchAll(/from "(@numerology\/[a-z-]+|@dawn-studio\/pronounce)"/g)) imported.add(m[1]);
  }
  assert.ok(imported.size > 0, "found no workspace imports in lib/ — the scan is broken");
  for (const name of imported)
    assert.ok(web.scripts.pretest.includes(`-w ${name}`), `pretest does not build ${name}, which lib/ imports`);
});
