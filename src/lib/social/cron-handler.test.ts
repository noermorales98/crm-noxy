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

test("falta configuración (error con nombres de variables) → 503 que dice qué falta, sin valores", async () => {
  const e = Object.assign(new Error("Falta configurar: R2_BUCKET."), { name: "SocialConfigError", missing: ["R2_BUCKET", "R2_ACCOUNT_ID"] });
  const r = await handleCron({ authorization: `Bearer ${S}`, secret: S, run: async () => { throw e; } });
  assert.equal(r.status, 503);
  assert.deepEqual(r.body, { error: "Falta configurar el servidor", code: "config", missing: ["R2_BUCKET", "R2_ACCOUNT_ID"] });
});

test("un error cualquiera con un campo `missing` que no son nombres de variable sigue siendo 500", async () => {
  const e = Object.assign(new Error("x"), { missing: ["valor con espacios y secreto"] });
  const r = await handleCron({ authorization: `Bearer ${S}`, secret: S, run: async () => { throw e; } });
  assert.equal(r.status, 500);
  assert.ok(!JSON.stringify(r.body).includes("secreto"));
});

test("un fallo inesperado se deja en el registro del servidor, sin salir en la respuesta", async () => {
  const seen: unknown[] = [];
  const r = await handleCron({ authorization: `Bearer ${S}`, secret: S, run: async () => { throw new Error("causa real"); }, onError: (err: unknown) => seen.push(err) });
  assert.equal(r.status, 500);
  assert.equal((seen[0] as Error).message, "causa real");
  assert.ok(!JSON.stringify(r.body).includes("causa real"));
});
