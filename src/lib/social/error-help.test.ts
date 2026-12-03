import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node runner requires an explicit extension.
import { SocialConfigError, configMissing } from "./config-error.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { helpFor } from "./error-help.ts";

test("configMissing lista solo los nombres de las variables vacías", () => {
  assert.deepEqual(configMissing({ A: "x", B: "", C: undefined, D: "  " }, ["A", "B", "C", "D"]), ["B", "C", "D"]);
  assert.deepEqual(configMissing({ A: "x" }, ["A"]), []);
});

test("SocialConfigError guarda los nombres que faltan y no ningún valor", () => {
  const e = new SocialConfigError(["META_APP_ID", "META_APP_SECRET"]);
  assert.deepEqual(e.missing, ["META_APP_ID", "META_APP_SECRET"]);
  assert.match(e.message, /META_APP_ID/);
});

test("helpFor: configuración faltante nombra las variables y dónde ponerlas", () => {
  const h = helpFor({ status: 503, code: "config", missing: ["META_APP_ID", "META_APP_SECRET"] });
  assert.match(h.title, /configur/i);
  assert.ok(h.steps.some((s: string) => s.includes("META_APP_ID") && s.includes("META_APP_SECRET")));
  assert.ok(h.steps.some((s: string) => /Vercel/.test(s)));
});

test("helpFor: cada situación conocida da título, causa y al menos un paso", () => {
  const cases = [
    { status: 401 }, { status: 403 }, { status: 404 }, { status: 409, code: "quota" }, { status: 409, code: "busy" },
    { status: 422 }, { status: 502 }, { status: 503, code: "DB_UNAVAILABLE" }, { status: 0 }, { status: 500 }, { status: 418 },
  ];
  for (const c of cases) {
    const h = helpFor(c);
    assert.ok(h.title && h.cause && h.steps.length >= 1, JSON.stringify(c));
  }
});

test("helpFor: sin conexión (status 0) pide revisar internet; 401 pide volver a entrar", () => {
  assert.match(helpFor({ status: 0 }).steps.join(" "), /conexión|internet/i);
  assert.match(helpFor({ status: 401 }).steps.join(" "), /iniciar sesión|volver a entrar/i);
});

test("helpFor: nunca incluye el mensaje crudo del servidor en los pasos", () => {
  const h = helpFor({ status: 500, message: "SECRETO-123" });
  assert.equal(JSON.stringify(h).includes("SECRETO-123"), false);
});
