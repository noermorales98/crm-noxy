import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's native TypeScript runner requires an explicit extension.
import { demoVideos } from "./video-demo.ts";
// @ts-expect-error Node's native TypeScript runner requires an explicit extension.
import { findings, splitPeriod } from "./video-dashboard.ts";

const NOW = Date.UTC(2026, 11, 7, 18);

test("datos de ejemplo: deterministas, en el pasado y con todos los campos", () => {
  const a = demoVideos(NOW);
  assert.deepEqual(a, demoVideos(NOW));
  assert.ok(a.length > 40);
  for (const v of a) {
    assert.ok(Date.parse(v.publishedAt!) <= NOW);
    assert.ok(v.reach! > 0 && v.views! > 0 && v.hookType && v.format && v.durationSeconds);
  }
});

test("datos de ejemplo: llenan los periodos cortos y dan conclusiones", () => {
  const a = demoVideos(NOW);
  assert.ok(splitPeriod(a, 30, NOW).current.length >= 8);
  assert.ok(findings(a).length >= 3);
});
