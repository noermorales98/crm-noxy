import assert from "node:assert/strict";
import test from "node:test";
import { mergeWidgets, splitWidgets } from "./dashboard-layout.ts";

const map = {
  a: { kind: "stat" as const },
  b: {},
  c: { kind: "stat" as const },
  d: {},
};

test("splitWidgets separa cifras y resto sin cambiar el orden relativo", () => {
  assert.deepEqual(splitWidgets(["d", "c", "b", "a"], map), { stats: ["c", "a"], others: ["d", "b"] });
});

test("splitWidgets descarta ids desconocidos", () => {
  assert.deepEqual(splitWidgets(["a", "zzz", "b"], map), { stats: ["a"], others: ["b"] });
});

test("splitWidgets sin cifras devuelve stats vacío", () => {
  assert.deepEqual(splitWidgets(["b", "d"], map), { stats: [], others: ["b", "d"] });
});

test("splitWidgets con lista vacía", () => {
  assert.deepEqual(splitWidgets([], map), { stats: [], others: [] });
});

test("mergeWidgets pone las cifras antes del resto", () => {
  assert.deepEqual(mergeWidgets(["c", "a"], ["d", "b"]), ["c", "a", "d", "b"]);
});

test("mergeWidgets sin cifras o sin resto", () => {
  assert.deepEqual(mergeWidgets([], ["b"]), ["b"]);
  assert.deepEqual(mergeWidgets(["a"], []), ["a"]);
});

test("split y merge son inversos para una lista con cifras primero", () => {
  const { stats, others } = splitWidgets(["a", "c", "b", "d"], map);
  assert.deepEqual(mergeWidgets(stats, others), ["a", "c", "b", "d"]);
});
