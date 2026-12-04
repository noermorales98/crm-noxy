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

// ───────────── Casos nuevos de la fase 2 (T117) ─────────────
test("helpFor: cada motivo de formato del video o del carrusel da una ayuda propia y dice qué hacer", () => {
  const expected: Record<string, RegExp> = {
    duration: /recort|duraci/i,
    size: /comprim|peso|liviano/i,
    format: /MP4|JPEG|exporta/i,
    ratio: /proporci|recort/i,
    resolution: /resoluci/i,
    unreadable: /otro archivo|leer/i,
    count: /1 a 10|un solo|exactamente|de 2 a 10/i,
  };
  for (const [code, re] of Object.entries(expected)) {
    const h = helpFor({ status: 422, code });
    assert.ok(h.title && h.cause && h.steps.length >= 1, code);
    assert.notEqual(h.title, helpFor({ status: 422 }).title, `${code}: no debe caer en el mensaje genérico`);
    assert.match(`${h.title} ${h.cause} ${h.steps.join(" ")}`, re, code);
  }
});

test("helpFor: acceso vencido pide reconectar la cuenta y dice dónde", () => {
  const h = helpFor({ status: 200, code: "reconnect" });
  assert.match(h.title, /reconect/i);
  assert.match(h.steps.join(" "), /Reconectar|Social Hub/);
});

test("helpFor: video rechazado por la red y video que tarda demasiado tienen su explicación", () => {
  const rejected = helpFor({ status: 200, code: "video_rejected" });
  assert.match(`${rejected.title} ${rejected.cause}`, /rechaz/i);
  assert.match(rejected.steps.join(" "), /MP4|otro|exporta/i);
  const slow = helpFor({ status: 200, code: "processing_timeout" });
  assert.match(`${slow.title} ${slow.cause}`, /tard|30 minutos|procesar/i);
  assert.match(slow.steps.join(" "), /volver a publicar|vuelve|reintenta/i);
});

test("helpFor: un archivo aún no subido o un carrusel incompleto se explican", () => {
  assert.match(helpFor({ status: 409, code: "not_uploaded" }).title, /subi/i);
  assert.match(helpFor({ status: 422, code: "accounts" }).title, /cuenta/i);
});

test("helpFor: las ayudas nuevas nunca repiten el mensaje crudo del servidor", () => {
  for (const code of ["duration", "size", "format", "ratio", "resolution", "unreadable", "count", "reconnect", "video_rejected", "processing_timeout", "not_uploaded", "accounts"]) {
    assert.equal(JSON.stringify(helpFor({ status: 422, code, message: "SECRETO-123" })).includes("SECRETO-123"), false, code);
  }
});

test("helpFor: la ayuda de espacio habla de «archivo», no solo de «imagen», porque ahora hay video", () => {
  assert.doesNotMatch(helpFor({ status: 409, code: "quota" }).title, /imagen/i);
});
