import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { checkCronAuth } from "./cron-auth.ts";

const S = "s".repeat(40);

test("secreto correcto en Bearer → ok", () => {
  assert.equal(checkCronAuth(`Bearer ${S}`, S), "ok");
});

test("sin secreto configurado → misconfigured (nunca abierto)", () => {
  for (const secret of [undefined, "", "   "]) assert.equal(checkCronAuth(`Bearer ${S}`, secret), "misconfigured");
  assert.equal(checkCronAuth(null, undefined), "misconfigured");
});

test("encabezado ausente, vacío, de otro esquema o con secreto distinto → unauthorized", () => {
  for (const h of [null, "", `Bearer`, `Bearer `, S, `Basic ${S}`, `Bearer ${S}x`, `Bearer ${S.slice(1)}`, `bearer ${S}`, `Bearer  ${S}`]) {
    assert.equal(checkCronAuth(h, S), "unauthorized", String(h));
  }
});

test("un secreto con salto de línea o espacios al final (error típico al pegarlo) sigue funcionando", () => {
  assert.equal(checkCronAuth(`Bearer ${S}`, `${S}\n`), "ok");
  assert.equal(checkCronAuth(`Bearer ${S}`, ` ${S} `), "ok");
});
