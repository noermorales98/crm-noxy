import assert from "node:assert/strict";
import test from "node:test";
import { withTimeout } from "./with-timeout.ts";

const later = <T>(value: T, ms: number) => new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));

test("devuelve el valor si llega a tiempo", async () => {
  assert.equal(await withTimeout(later("ok", 5), 200, "tarde"), "ok");
});

test("devuelve el respaldo si tarda más que el límite", async () => {
  assert.equal(await withTimeout(later("ok", 200), 10, "tarde"), "tarde");
});

test("si la promesa falla, falla igual (no se traga el error)", async () => {
  await assert.rejects(withTimeout(Promise.reject(new Error("boom")), 200, "tarde"), /boom/);
});

test("no deja un temporizador vivo cuando la promesa llega a tiempo", async () => {
  const t0 = Date.now();
  await withTimeout(Promise.resolve(1), 5_000, 0);
  assert.ok(Date.now() - t0 < 500);
});
