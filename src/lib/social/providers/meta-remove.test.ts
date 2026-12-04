import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { MetaProvider } from "./meta.ts";

type Call = { method: string; url: string };
type Reply = { status: number; json: unknown } | Error;
type Out = { ok: boolean; gone?: boolean; reason?: string; reconnect?: boolean; retriable?: boolean };

function setup(reply: Reply) {
  const calls: Call[] = [];
  const http = async (method: "GET" | "POST" | "DELETE", url: string) => {
    calls.push({ method, url });
    if (reply instanceof Error) throw reply;
    return reply;
  };
  const p = new MetaProvider({ http, graphVersion: "v21.0" });
  return { calls, remove: async (network: string, id: string): Promise<Out> => (await p.remove({ network, accessToken: "TOK" }, id)) as Out };
}

test("Facebook: DELETE al id de la publicación con el token de la página", async () => {
  const { calls, remove } = setup({ status: 200, json: { success: true } });
  const r = await remove("FACEBOOK", "pg1_post9");
  assert.equal(r.ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, "DELETE");
  assert.match(calls[0].url, /^https:\/\/graph\.facebook\.com\/v21\.0\/pg1_post9\?/);
  assert.match(calls[0].url, /access_token=TOK/);
});

test("Instagram: DELETE al id del medio", async () => {
  const { calls, remove } = setup({ status: 200, json: { success: true } });
  assert.equal((await remove("INSTAGRAM", "178900")).ok, true);
  assert.match(calls[0].url, /\/178900\?/);
});

test("si ya no existe en la red cuenta como borrado (el reintento es seguro)", async () => {
  for (const reply of [
    { status: 404, json: null },
    { status: 400, json: { error: { code: 100, error_subcode: 33, message: "Objeto no disponible" } } },
    { status: 400, json: { error: { code: 100, message: "Unsupported delete request. Object with ID '1' does not exist" } } },
  ]) {
    const r = await setup(reply).remove("FACEBOOK", "x");
    assert.equal(r.ok, true);
    assert.equal(r.gone, true);
  }
});

test("acceso vencido o sin permiso: pide reconectar y no reintenta solo", async () => {
  const r = await setup({ status: 400, json: { error: { code: 190, message: "expired" } } }).remove("INSTAGRAM", "x");
  assert.equal(r.ok, false);
  assert.equal(r.reconnect, true);
  assert.match(String(r.reason), /Instagram/);
  const perm = await setup({ status: 403, json: { error: { code: 200, message: "(#200) permission" } } }).remove("FACEBOOK", "x");
  assert.equal(perm.ok, false);
  assert.equal(perm.reconnect, true);
  assert.match(String(perm.reason), /Facebook/);
});

test("fallo de Meta o de conexión: se puede reintentar", async () => {
  const net = await setup(new Error("boom")).remove("FACEBOOK", "x");
  assert.deepEqual([net.ok, net.retriable], [false, true]);
  const five = await setup({ status: 500, json: null }).remove("FACEBOOK", "x");
  assert.deepEqual([five.ok, five.retriable], [false, true]);
  const limit = await setup({ status: 400, json: { error: { code: 4 } } }).remove("FACEBOOK", "x");
  assert.deepEqual([limit.ok, limit.retriable], [false, true]);
});

test("rechazo definitivo de Meta: dice la red y el código, sin filtrar el token", async () => {
  const r = await setup({ status: 400, json: { error: { code: 100, message: "otra cosa access_token=TOK" } } }).remove("INSTAGRAM", "x");
  assert.equal(r.ok, false);
  assert.equal(r.retriable, false);
  assert.match(String(r.reason), /Instagram/);
  assert.match(String(r.reason), /100/);
  assert.doesNotMatch(String(r.reason), /TOK/);
});
