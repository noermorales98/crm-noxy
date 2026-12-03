import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { handleCron } from "./cron-handler.ts";

const S = "s".repeat(40);
const run = (calls: string[]) => async () => { calls.push("run"); return { due: 0, published: 0, failed: 0, remaining: false }; };

test("sin secreto configurado → 503 y no ejecuta nada", async () => {
  const calls: string[] = [];
  const r = await handleCron({ authorization: `Bearer ${S}`, secret: undefined, run: run(calls) });
  assert.equal(r.status, 503);
  assert.deepEqual(calls, []);
});

test("sin encabezado o con otro secreto → 401 y no ejecuta nada", async () => {
  const calls: string[] = [];
  for (const authorization of [null, "Bearer x", S]) {
    assert.equal((await handleCron({ authorization, secret: S, run: run(calls) })).status, 401);
  }
  assert.deepEqual(calls, []);
});

test("secreto correcto → 200 con el resultado y ejecuta una vez", async () => {
  const calls: string[] = [];
  const r = await handleCron({ authorization: `Bearer ${S}`, secret: S, run: run(calls) });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { due: 0, published: 0, failed: 0, remaining: false });
  assert.deepEqual(calls, ["run"]);
});

test("si la ejecución falla → 500 genérico, sin detalle", async () => {
  const r = await handleCron({ authorization: `Bearer ${S}`, secret: S, run: async () => { throw new Error("detalle interno con TOKEN"); } });
  assert.equal(r.status, 500);
  assert.ok(!JSON.stringify(r.body).includes("TOKEN"));
});
