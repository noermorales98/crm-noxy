import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error: node --test carga el .ts directo
import { crossedThresholds, thresholdsToClear, usage, wouldExceed } from "./quota.ts";

const GB = 1024 ** 3;
const MAX = 8 * GB;

test("usage suma solo los archivos que aún existen", () => {
  const rows = [
    { bytes: 100, deletedAt: null },
    { bytes: 250, deletedAt: null },
    { bytes: 9999, deletedAt: new Date() },
  ];
  assert.equal(usage(rows), 350);
  assert.equal(usage([]), 0);
});

test("wouldExceed: 7,95 GB + un archivo que pasa de 8 GB excede; justo 8 GB cabe", () => {
  const used = 7.95 * GB;
  assert.equal(wouldExceed(used, 0.06 * GB, MAX), true);
  assert.equal(wouldExceed(used, 0.05 * GB, MAX), false);
  assert.equal(wouldExceed(MAX, 1, MAX), true);
  assert.equal(wouldExceed(MAX - 10, 10, MAX), false, "llegar exactamente al tope sí cabe");
});

test("crossedThresholds avisa una vez por umbral al cruzar hacia arriba", () => {
  assert.deepEqual(crossedThresholds(60, 72, []), [70]);
  assert.deepEqual(crossedThresholds(72, 86, [70]), [85]);
  assert.deepEqual(crossedThresholds(86, 96, [70, 85]), [95]);
});

test("crossedThresholds no repite un umbral con aviso vigente y salta varios a la vez", () => {
  assert.deepEqual(crossedThresholds(60, 75, [70]), [], "ya avisó el 70");
  assert.deepEqual(crossedThresholds(10, 96, []), [70, 85, 95], "un salto grande cruza los tres");
  assert.deepEqual(crossedThresholds(72, 74, []), [], "subir sin cruzar ningún umbral nuevo (el 70 ya se pasó antes) no avisa");
});

test("crossedThresholds ignora una bajada y el valor exacto del umbral cuenta como cruzado", () => {
  assert.deepEqual(crossedThresholds(90, 60, []), []);
  assert.deepEqual(crossedThresholds(69.9, 70, []), [70]);
});

test("thresholdsToClear: solo reinicia el umbral cuando el uso baja 5 puntos o más por debajo", () => {
  assert.deepEqual(thresholdsToClear(64, [70]), [70], "70 − 6 puntos: se reinicia");
  assert.deepEqual(thresholdsToClear(65, [70]), [70], "70 − 5 puntos exactos: se reinicia");
  assert.deepEqual(thresholdsToClear(66, [70]), [], "baja solo 4 puntos: no se reinicia");
  assert.deepEqual(thresholdsToClear(50, [70, 85, 95]), [70, 85, 95]);
  assert.deepEqual(thresholdsToClear(80, [70, 85, 95]), [85, 95], "el 70 sigue vigente: 80 > 70");
});

test("tras reiniciarse un umbral, volver a cruzarlo avisa de nuevo", () => {
  let active = [70] as (70 | 85 | 95)[];
  const cleared = thresholdsToClear(60, active);
  active = active.filter((t) => !cleared.includes(t));
  assert.deepEqual(crossedThresholds(60, 71, active), [70]);
});
