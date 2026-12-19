import assert from "node:assert/strict";
import test from "node:test";
import { applyViewResult, chunk, createViewsClient, missingDataKeys, type FetchLike } from "./dashboard-views-client.ts";
import type { DashboardViewDTO, ViewResult } from "./dashboard-views.ts";

const view = (id: string, name: string, preset: DashboardViewDTO["preset"] = null, position = 0): DashboardViewDTO => ({
  id,
  name,
  preset,
  widgets: [],
  tabs: [],
  position,
});
const widgetMap = { a: { dataKeys: ["k1", "k2"] }, b: { dataKeys: ["k2", "k3"] }, c: { dataKeys: [] } };
const tabMap = { t: { dataKey: "k4" } };

test("missingDataKeys devuelve solo las claves sin dato, sin repetir y sin ids desconocidos", () => {
  assert.deepEqual(missingDataKeys(["a", "b", "c", "zzz"], { k1: 1 }, widgetMap), ["k2", "k3"]);
  assert.deepEqual(missingDataKeys(["a"], { k1: 1, k2: 0 }, widgetMap), []);
  assert.deepEqual(missingDataKeys([], {}, widgetMap), []);
});

test("missingDataKeys considera el dato de las pestañas y trata null como presente", () => {
  assert.deepEqual(missingDataKeys(["a"], { k1: null, k2: null }, widgetMap, ["t", "x"], tabMap), ["k4"]);
  assert.deepEqual(missingDataKeys(["a"], { k1: undefined, k2: 1 }, widgetMap), ["k1"]);
});

test("chunk parte en tandas de 12 como máximo y conserva el orden", () => {
  const keys = Array.from({ length: 25 }, (_, i) => `k${i}`);
  const parts = chunk(keys, 12);
  assert.deepEqual(parts.map((p) => p.length), [12, 12, 1]);
  assert.deepEqual(parts.flat(), keys);
  assert.deepEqual(chunk([], 12), []);
  assert.deepEqual(chunk(keys.slice(0, 12)).length, 1);
});

test("applyViewResult sustituye los ids preset por los reales y re-resuelve la vista activa", () => {
  const state = { views: [view("preset:mi-dia", "Mi día", "mi-dia"), view("preset:ventas", "Ventas", "ventas", 1)], activeId: "preset:ventas" };
  const result: ViewResult = {
    views: [view("r1", "Mi día", "mi-dia"), view("r2", "Ventas", "ventas", 1)],
    activeId: "r2",
  };
  const next = applyViewResult(state, result);
  assert.deepEqual(next.views.map((v) => v.id), ["r1", "r2"]);
  assert.equal(next.activeId, "r2");
});

test("applyViewResult mantiene la vista local aunque el servidor devuelva otra activa (cambio durante un guardado)", () => {
  const state = { views: [view("r1", "A"), view("r2", "B", null, 1)], activeId: "r2" };
  const next = applyViewResult(state, { views: state.views, activeId: "r1" });
  assert.equal(next.activeId, "r2");
});

test("applyViewResult cae a la activa del servidor si la local ya no existe, y la adopta con adoptActive", () => {
  const state = { views: [view("r1", "A"), view("r2", "B", null, 1)], activeId: "r2" };
  const result: ViewResult = { views: [view("r1", "A")], activeId: "r1" };
  assert.equal(applyViewResult(state, result).activeId, "r1");
  const both: ViewResult = { views: state.views, activeId: "r1" };
  assert.equal(applyViewResult(state, both, { adoptActive: true }).activeId, "r1");
});

type Call = { url: string; init: RequestInit };
function fakeFetch(status: number, body: unknown, calls: Call[] = []): FetchLike {
  return async (url, init = {}) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  };
}
const okResult: ViewResult = { views: [view("r1", "A")], activeId: "r1" };

test("el cliente llama a cada ruta con método, cuerpo, no-store y keepalive opcional", async () => {
  const calls: Call[] = [];
  const client = createViewsClient(fakeFetch(200, okResult, calls));
  await client.create({ name: "Nueva", from: "empty" });
  await client.rename("r 1", "X");
  await client.restore("r1");
  await client.remove("r1");
  await client.saveLayout("preset:ventas", { widgets: ["a"], tabs: [] }, true);
  await client.setActive("r1");
  assert.deepEqual(
    calls.map((c) => [c.init.method, c.url]),
    [
      ["POST", "/api/dashboard-views"],
      ["PATCH", "/api/dashboard-views/r%201"],
      ["PATCH", "/api/dashboard-views/r1"],
      ["DELETE", "/api/dashboard-views/r1"],
      ["PATCH", "/api/dashboard-views/preset%3Aventas"],
      ["PUT", "/api/dashboard-views/active"],
    ],
  );
  assert.deepEqual(JSON.parse(String(calls[0].init.body)), { name: "Nueva", from: "empty" });
  assert.deepEqual(JSON.parse(String(calls[1].init.body)), { name: "X" });
  assert.deepEqual(JSON.parse(String(calls[2].init.body)), { restore: true });
  assert.equal(calls[3].init.body, undefined);
  assert.deepEqual(JSON.parse(String(calls[4].init.body)), { widgets: ["a"], tabs: [] });
  assert.deepEqual(JSON.parse(String(calls[5].init.body)), { id: "r1" });
  for (const c of calls) assert.equal(c.init.cache, "no-store");
  assert.equal(calls[4].init.keepalive, true);
  assert.equal(calls[0].init.keepalive, undefined);
});

test("el cliente devuelve el ViewResult en éxito", async () => {
  const client = createViewsClient(fakeFetch(201, okResult));
  assert.deepEqual(await client.create({ name: "A", from: "ventas" }), okResult);
});

test("el cliente usa el error del cuerpo en 400, 409 y 422", async () => {
  for (const status of [400, 409, 422]) {
    const client = createViewsClient(fakeFetch(status, { error: "Ya tienes una vista con ese nombre" }));
    assert.deepEqual(await client.rename("r1", "x"), { error: "Ya tienes una vista con ese nombre" });
  }
  const sinCuerpo = createViewsClient(async () => new Response("no json", { status: 409 }));
  const out = await sinCuerpo.rename("r1", "x");
  assert.ok("error" in out && out.error.length > 0);
});

test("el cliente traduce 503, 404, 401, 500 y la red caída a mensajes en español", async () => {
  const msg = async (status: number) => (await createViewsClient(fakeFetch(status, { error: "interno" })).remove("r1")) as { error: string };
  assert.equal((await msg(503)).error, "Las vistas no están disponibles ahora");
  assert.match((await msg(404)).error, /ya no existe/);
  assert.match((await msg(401)).error, /sesión/);
  const e500 = (await msg(500)).error;
  assert.notEqual(e500, "interno");
  assert.ok(e500.length > 0);
  const caido = createViewsClient(async () => {
    throw new TypeError("fetch failed");
  });
  assert.deepEqual(await caido.saveLayout("r1", { widgets: [], tabs: [] }), { error: "Sin conexión. Intenta de nuevo." });
});

test("una respuesta 200 sin la forma de ViewResult es un error, no un estado roto", async () => {
  const client = createViewsClient(fakeFetch(200, { views: "no" }));
  const out = await client.setActive("r1");
  assert.ok("error" in out);
});
