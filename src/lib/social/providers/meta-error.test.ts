import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { MetaProvider } from "./meta.ts";

type Reply = { status: number; json: unknown };
type Detail = { httpStatus?: number; code?: number; subcode?: number; type?: string; message?: string; userTitle?: string; userMsg?: string; traceId?: string; transient?: boolean };
type Res = { state?: string; ok?: boolean; reason: string; retriable: boolean; outcomeUnknown: boolean; reconnect: boolean; detail?: Detail };

function provider(script: (url: string, method: string) => Reply) {
  const http = async (method: "GET" | "POST" | "DELETE", url: string) => script(url, method);
  return new MetaProvider({ http, sleep: async () => {}, now: () => 0, graphVersion: "v21.0" });
}
type Prov = InstanceType<typeof MetaProvider>;
const ig = { network: "INSTAGRAM", externalId: "ig1", accessToken: "TOK", caption: "Hola" };
const fb = { network: "FACEBOOK", externalId: "pg1", accessToken: "TOK", caption: "Hola" };
const V = [{ url: "https://media.noxthy.co/social/o1/c1/v1.mp4", kind: "VIDEO" as const }];
const reel = async (p: Prov, t = ig) => (await p.start(t, { format: "REEL", media: V })) as unknown as Res;
const bad = (error: Record<string, unknown>, status = 400): Reply => ({ status, json: { error } });

test("Reel rechazado con código 100 y subcódigo: el detalle conserva todo lo que Meta dijo", async () => {
  const p = provider(() => bad({ code: 100, error_subcode: 2207026, type: "OAuthException", message: "Unsupported format", error_user_title: "Video no admitido", error_user_msg: "Usa MP4 H.264.", fbtrace_id: "A1b2C3d4", is_transient: false }));
  const r = await reel(p);
  assert.equal(r.state, "FAILED");
  assert.deepEqual(r.detail, { httpStatus: 400, code: 100, subcode: 2207026, type: "OAuthException", message: "Unsupported format", userTitle: "Video no admitido", userMsg: "Usa MP4 H.264.", traceId: "A1b2C3d4", transient: false });
  assert.equal(r.retriable, false, "un rechazo con código 100 sigue siendo permanente");
  assert.equal(r.reconnect, false);
  assert.equal(r.outcomeUnknown, false);
  assert.match(r.reason, /código 100/);
  assert.match(r.reason, /subcódigo 2207026/);
  assert.match(r.reason, /^Meta (rechazó la publicación|no admitió la historia)/);
});

test("código 100 sin subcódigo ni mensaje: el resumen corto dice que la causa es indeterminada y no la adivina", async () => {
  const r = await reel(provider(() => bad({ code: 100 })));
  assert.deepEqual(r.detail, { httpStatus: 400, code: 100 });
  assert.match(r.reason, /código 100/);
  assert.match(r.reason, /indetermin/i);
  assert.doesNotMatch(r.reason, /token|vencid|límite|bloque|acceso/i);
  assert.equal(r.retriable, false);
  assert.equal(r.reconnect, false);
});

test("el texto corto no copia el mensaje de Meta; el detalle lo guarda saneado", async () => {
  const r = await reel(provider(() => bad({ code: 100, error_subcode: 33, message: "Mira EAABsbCS1iHgBO7ZCtoken y access_token=EAAXYZ123456789 y Bearer abc.def", error_user_msg: "Sin token: access_token=EAAXYZ123456789" })));
  assert.doesNotMatch(r.reason, /EAAB|EAAXYZ|abc\.def|Mira/);
  const blob = JSON.stringify(r);
  for (const leak of ["EAABsbCS", "EAAXYZ123456789", "abc.def"]) assert.equal(blob.includes(leak), false, leak);
  assert.match(String(r.detail?.message), /Mira/);
});

test("error que Meta marca como pasajero antes de enviar: se puede reintentar", async () => {
  const r = await reel(provider(() => bad({ code: 2, message: "Service temporarily unavailable", is_transient: true }, 500)));
  assert.equal(r.retriable, true);
  assert.equal(r.detail?.transient, true);
  const marked = await reel(provider(() => bad({ code: 100, is_transient: true })));
  assert.equal(marked.retriable, true, "si Meta lo marca pasajero, se respeta");
});

test("error pasajero DESPUÉS de enviar publicar: resultado incierto, nunca reintento automático (protege de duplicados)", async () => {
  const p = provider((url) => (url.endsWith("/media_publish") ? bad({ code: 2, is_transient: true }, 500) : url.includes("status_code") ? { status: 200, json: { status_code: "FINISHED" } } : { status: 200, json: { id: "c1" } }));
  const r = (await p.publishStep(ig, { url: "https://media.noxthy.co/social/o1/c1/m.jpg" })) as unknown as Res;
  assert.equal(r.ok, false);
  assert.equal(r.outcomeUnknown, true);
  assert.equal(r.retriable, false);
  assert.equal(r.detail?.code, 2);
});

test("imagen: publishStep también adjunta el detalle", async () => {
  const p = provider(() => bad({ code: 100, error_subcode: 2207052, error_user_msg: "No se pudo descargar la imagen." }));
  const r = (await p.publishStep(fb, { url: "https://media.noxthy.co/social/o1/c1/m.jpg" })) as unknown as Res;
  assert.equal(r.ok, false);
  assert.equal(r.detail?.subcode, 2207052);
  assert.equal(r.detail?.userMsg, "No se pudo descargar la imagen.");
});

test("consulta de un video que falló: el detalle llega en check()", async () => {
  const p = provider(() => bad({ code: 100, error_subcode: 2207003, message: "Timeout" }));
  const r = (await p.check(ig, "c1")) as unknown as Res;
  assert.equal(r.state, "FAILED");
  assert.equal(r.detail?.subcode, 2207003);
});

test("acceso vencido sigue pidiendo reconectar, y lleva el código que lo demuestra", async () => {
  const r = await reel(provider(() => bad({ code: 190, error_subcode: 463, message: "Session expired" })));
  assert.equal(r.reconnect, true);
  assert.equal(r.detail?.code, 190);
  assert.equal(r.detail?.subcode, 463);
});

test("sin respuesta de Meta no hay detalle que inventar", async () => {
  const http = async () => { throw new Error("red"); };
  const p = new MetaProvider({ http, sleep: async () => {}, now: () => 0, graphVersion: "v21.0" });
  const r = (await p.start(ig, { format: "REEL", media: V })) as unknown as Res;
  assert.equal(r.state, "FAILED");
  assert.equal(r.detail, undefined);
});

test("historia rechazada: el mensaje habla de la historia y el detalle se conserva", async () => {
  const p = provider(() => bad({ code: 100, error_subcode: 9 }));
  const r = (await p.start(ig, { format: "STORY", media: [{ url: "https://media.noxthy.co/social/o1/c1/m.jpg", kind: "IMAGE" }] })) as unknown as Res;
  assert.match(r.reason, /historia/);
  assert.equal(r.detail?.subcode, 9);
});
