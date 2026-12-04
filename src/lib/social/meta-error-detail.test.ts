import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { detailFromGraph, exposeTargetDetail, parseDetail, redact, serializeDetail, summarizeDetail } from "./meta-error-detail.ts";

const graph = (error: Record<string, unknown>) => ({ error });

test("conserva los campos de Graph que estén presentes", () => {
  const d = detailFromGraph(400, graph({ code: 100, error_subcode: 2207026, type: "OAuthException", message: "Unsupported video", error_user_title: "Video no admitido", error_user_msg: "Usa MP4 H.264.", fbtrace_id: "AbCdEf123", is_transient: false }));
  assert.deepEqual(d, { httpStatus: 400, code: 100, subcode: 2207026, type: "OAuthException", message: "Unsupported video", userTitle: "Video no admitido", userMsg: "Usa MP4 H.264.", traceId: "AbCdEf123", transient: false });
});

test("solo código 100: no inventa subcódigo ni mensaje", () => {
  const d = detailFromGraph(400, graph({ code: 100 }));
  assert.deepEqual(d, { httpStatus: 400, code: 100 });
});

test("sin cuerpo de error guarda solo el estado HTTP; sin nada útil devuelve null", () => {
  assert.deepEqual(detailFromGraph(502, null), { httpStatus: 502 });
  assert.equal(detailFromGraph(0, null), null);
});

test("ignora campos de tipo equivocado y no copia claves desconocidas", () => {
  const d = detailFromGraph(400, graph({ code: "100", error_subcode: 1.5, type: 7, message: { a: 1 }, fbtrace_id: "x y!", access_token: "EAAB123", error_data: { secret: "s" }, extra: "z" }));
  assert.deepEqual(d, { httpStatus: 400 });
  assert.equal(JSON.stringify(d).includes("EAAB"), false);
});

test("limita la longitud de cada texto", () => {
  const long = "a ".repeat(1000);
  const d = detailFromGraph(400, graph({ message: long, error_user_msg: long, error_user_title: long, type: long }));
  assert.ok((d?.message ?? "").length <= 300);
  assert.ok((d?.userMsg ?? "").length <= 300);
  assert.ok((d?.userTitle ?? "").length <= 120);
  assert.ok((d?.type ?? "").length <= 60);
});

test("quita tokens, cabeceras, secretos y URLs con parámetros del texto de Meta", () => {
  const nasty = "fallo access_token=EAABsbCS1iHgBO7ZC y Bearer abc.def-123 y client_secret=zzz en https://graph.facebook.com/v21.0/1/media?access_token=EAAXYZ&x=1#frag y EAAGm0PX4ZCpsBAKtoken1234567890abcd";
  const d = detailFromGraph(400, graph({ message: nasty, error_user_msg: nasty, error_user_title: nasty }));
  const blob = JSON.stringify(d);
  for (const bad of ["EAAB", "abc.def-123", "zzz", "EAAXYZ", "x=1", "frag", "EAAGm0PX"]) assert.equal(blob.includes(bad), false, bad);
  assert.match(String(d?.message), /quitado/);
});

test("quita el token literal aunque no tenga forma de token", () => {
  const d = detailFromGraph(400, graph({ message: "la clave SECRETO-RARO-1 falló" }), ["SECRETO-RARO-1"]);
  assert.equal(JSON.stringify(d).includes("SECRETO-RARO-1"), false);
  assert.equal(redact("hola SECRETO-RARO-1", ["SECRETO-RARO-1"]), "hola [quitado]");
  assert.equal(redact("hola", ["", "ab"]), "hola", "los secretos vacíos o triviales no rompen el texto");
});

test("serializa con tope y parseDetail solo acepta lo que reconoce", () => {
  const d = { httpStatus: 400, code: 100, subcode: 33, message: "x" };
  const raw = serializeDetail(d);
  assert.ok(raw && raw.length < 2000);
  assert.deepEqual(parseDetail(raw), d);
  assert.equal(serializeDetail(null), null);
  assert.equal(parseDetail(null), null);
  assert.equal(parseDetail("no es json"), null);
  assert.equal(parseDetail("[1,2]"), null);
  assert.deepEqual(parseDetail(JSON.stringify({ code: 100, token: "EAAB", raro: 1 })), { code: 100 }, "descarta lo desconocido al leer");
});

test("resumen: código 100 sin subcódigo ni mensaje es causa indeterminada, sin culpar al token ni al límite", () => {
  const s = summarizeDetail({ httpStatus: 400, code: 100 });
  assert.equal(s.cause, "indeterminate");
  assert.match(s.headline, /indetermin/i);
  assert.doesNotMatch(s.headline, /token|vencid|límite|bloque/i);
});

test("resumen: usa el mensaje para el usuario que da Meta, con su título", () => {
  const s = summarizeDetail({ code: 100, subcode: 2207026, userTitle: "Video no admitido", userMsg: "Usa MP4 H.264." });
  assert.equal(s.cause, "meta_message");
  assert.match(s.headline, /Video no admitido/);
  assert.match(s.headline, /Usa MP4 H\.264\./);
});

test("resumen: con subcódigo pero sin mensaje de usuario lo cita tal cual, sin interpretarlo", () => {
  const s = summarizeDetail({ code: 100, subcode: 33, message: "Unsupported get request" });
  assert.equal(s.cause, "meta_code");
  assert.match(s.headline, /100/);
  assert.match(s.headline, /33/);
});

test("resumen: transitorio solo si Meta lo marca", () => {
  assert.equal(summarizeDetail({ code: 2, transient: true }).cause, "transient");
  assert.notEqual(summarizeDetail({ code: 100, transient: false }).cause, "transient");
});

test("resumen sin detalle: no hay nada que explicar", () => {
  assert.equal(summarizeDetail(null).cause, "none");
});

const ex = (t: Record<string, unknown>) => exposeTargetDetail(t as { errorDetail?: string | null }) as Record<string, unknown>;

test("exposeTargetDetail: el API entrega el detalle validado, nunca el texto guardado", () => {
  const out = ex({ id: "t1", error: "x", errorDetail: JSON.stringify({ code: 100, subcode: 7, token: "EAAB", otro: 1 }) });
  assert.deepEqual(out, { id: "t1", error: "x", errorDetail: { code: 100, subcode: 7 } });
  assert.equal(ex({ id: "t2", errorDetail: null }).errorDetail, null);
  assert.equal(ex({ id: "t3", errorDetail: "{roto" }).errorDetail, null);
  assert.equal(ex({ id: "t4" }).errorDetail, null);
});
