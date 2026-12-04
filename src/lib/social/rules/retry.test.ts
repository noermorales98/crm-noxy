import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error: node --test carga el .ts directo
import { MAX_AUTO_ATTEMPTS, nextRetry } from "./retry.ts";

const NOW = new Date("2026-12-04T12:00:00Z");
const MIN = 60_000;
const at = (d: { final: boolean; at?: Date }) => (d.final ? assert.fail("se esperaba un reintento") : (d.at as Date).getTime() - NOW.getTime());

test("el tope son 3 intentos en total", () => assert.equal(MAX_AUTO_ATTEMPTS, 3));

test("tras el 1.er fallo espera 5 minutos y tras el 2.º, 30 minutos", () => {
  assert.equal(at(nextRetry({ attempts: 1, retriable: true, outcomeUnknown: false }, NOW)), 5 * MIN);
  assert.equal(at(nextRetry({ attempts: 2, retriable: true, outcomeUnknown: false }, NOW)), 30 * MIN);
});

test("al fallar el 3.er intento ya no hay más: es definitivo", () => {
  assert.deepEqual(nextRetry({ attempts: 3, retriable: true, outcomeUnknown: false }, NOW), { final: true });
  assert.deepEqual(nextRetry({ attempts: 7, retriable: true, outcomeUnknown: false }, NOW), { final: true });
});

test("un resultado incierto NUNCA se reintenta solo, ni al primer fallo", () => {
  for (const attempts of [1, 2, 3]) assert.deepEqual(nextRetry({ attempts, retriable: true, outcomeUnknown: true }, NOW), { final: true }, `attempts=${attempts}`);
  assert.deepEqual(nextRetry({ attempts: 1, retriable: false, outcomeUnknown: true }, NOW), { final: true });
});

test("lo que no es pasajero no se reintenta", () => {
  assert.deepEqual(nextRetry({ attempts: 1, retriable: false, outcomeUnknown: false }, NOW), { final: true });
});

test("si el contador viniera en 0 se trata como el primer fallo", () => {
  assert.equal(at(nextRetry({ attempts: 0, retriable: true, outcomeUnknown: false }, NOW)), 5 * MIN);
});

test("un video se consulta cada 5 minutos y se da por fallado a los 30", async () => {
  // @ts-expect-error: node --test carga el .ts directo
  const m = await import("./retry.ts");
  assert.equal(m.CHECK_EVERY_MS, 5 * MIN);
  assert.equal(m.PROCESSING_TIMEOUT_MS, 30 * MIN);
});
