import assert from "node:assert/strict";
import test from "node:test";
import { createTimedCache } from "./timed-cache.ts";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("un dato fresco se devuelve sin volver a pedirlo", async () => {
  const cache = createTimedCache<number>({ ttlMs: 1000 });
  let calls = 0;
  const load = async () => ++calls;
  assert.equal(await cache.get("a", load, 100), 1);
  assert.equal(await cache.get("a", load, 100), 1);
  assert.equal(calls, 1);
});

test("claves distintas no se mezclan", async () => {
  const cache = createTimedCache<string>({ ttlMs: 1000 });
  assert.equal(await cache.get("a", async () => "A", 100), "A");
  assert.equal(await cache.get("b", async () => "B", 100), "B");
});

test("dos peticiones a la vez comparten una sola llamada", async () => {
  const cache = createTimedCache<number>({ ttlMs: 1000 });
  let calls = 0;
  const load = async () => {
    calls++;
    await sleep(20);
    return 7;
  };
  const [x, y] = await Promise.all([cache.get("a", load, 200), cache.get("a", load, 200)]);
  assert.deepEqual([x, y], [7, 7]);
  assert.equal(calls, 1);
});

test("si tarda más del límite y no hay dato previo devuelve null, y la petición sigue y rellena la caché", async () => {
  const cache = createTimedCache<number>({ ttlMs: 1000 });
  const slow = async () => {
    await sleep(60);
    return 5;
  };
  assert.equal(await cache.get("a", slow, 10), null);
  await sleep(80);
  assert.equal(await cache.get("a", async () => 99, 10), 5);
});

test("si tarda más del límite devuelve el dato caducado en vez de esperar", async () => {
  const cache = createTimedCache<number>({ ttlMs: 100 });
  assert.equal(await cache.get("a", async () => 1, 100), 1);
  await sleep(120); // caducado
  const slow = async () => {
    await sleep(50);
    return 2;
  };
  const started = Date.now();
  assert.equal(await cache.get("a", slow, 10), 1);
  assert.ok(Date.now() - started < 40, "no esperó a la petición lenta");
  await sleep(70); // la petición lenta ya acabó y está fresca (<100 ms)
  assert.equal(await cache.get("a", async () => 3, 10), 2, "la petición lenta refrescó la caché");
});

test("si la petición falla y hay dato caducado devuelve el caducado", async () => {
  const cache = createTimedCache<number>({ ttlMs: 5 });
  await cache.get("a", async () => 1, 100);
  await sleep(15);
  assert.equal(await cache.get("a", async () => Promise.reject(new Error("x")), 100), 1);
});

test("si la petición falla y no hay dato previo el error se propaga, y no se guarda", async () => {
  const cache = createTimedCache<number>({ ttlMs: 1000 });
  await assert.rejects(cache.get("a", async () => Promise.reject(new Error("boom")), 100), /boom/);
  assert.equal(await cache.get("a", async () => 4, 100), 4);
});

test("una petición lenta que acaba fallando en segundo plano no deja un rechazo sin tratar", async () => {
  const cache = createTimedCache<number>({ ttlMs: 1000 });
  const failing = async () => {
    await sleep(30);
    throw new Error("tarde");
  };
  assert.equal(await cache.get("a", failing, 5), null);
  await sleep(50); // si hubiera rechazo sin tratar, node:test lo marcaría como fallo
});

test("el tope de entradas expulsa la más antigua", async () => {
  const cache = createTimedCache<number>({ ttlMs: 1000, maxEntries: 2 });
  let calls = 0;
  const load = async () => ++calls;
  await cache.get("a", load, 100);
  await cache.get("b", load, 100);
  await cache.get("c", load, 100); // expulsa a
  assert.equal(calls, 3);
  await cache.get("b", load, 100);
  await cache.get("c", load, 100);
  assert.equal(calls, 3, "b y c siguen en caché");
  await cache.get("a", load, 100);
  assert.equal(calls, 4, "a se volvió a pedir");
});
