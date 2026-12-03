import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { ClientPurger, StoragePurgeError } from "./purge.ts";
// @ts-expect-error node --test carga el .ts directo
import { MemoryStorage } from "./storage/memory.ts";

function setup(opts: { rows?: { id: string; r2Key: string }[]; extraKeys?: string[]; failDelete?: boolean } = {}) {
  const storage = new MemoryStorage();
  const rows = opts.rows ?? [{ id: "m1", r2Key: "social/o1/c1/a.jpg" }, { id: "m2", r2Key: "social/o1/c1/b.jpg" }];
  for (const r of rows) storage.put(r.r2Key, Buffer.alloc(1), "image/jpeg");
  for (const k of opts.extraKeys ?? []) storage.put(k, Buffer.alloc(1), "image/jpeg");
  storage.put("social/o1/c2/otro-cliente.jpg", Buffer.alloc(1), "image/jpeg");
  storage.put("social/o2/c1/otra-org.jpg", Buffer.alloc(1), "image/jpeg");
  storage.put("social/o1/c10/parecido.jpg", Buffer.alloc(1), "image/jpeg"); // id que empieza igual: el prefijo lleva "/" final
  if (opts.failDelete) storage.failDelete = true;
  const released: string[] = [];
  const audits: { orgId: string; event: string; targetId?: string; detail: Record<string, unknown> }[] = [];
  const db = { async activeMedia(orgId: string, clientId: string) { return orgId === "o1" && clientId === "c1" ? rows : []; } };
  const purger = new ClientPurger({ db, storage, quota: { async release(_o: string, id: string) { released.push(id); } }, audit: async (orgId: string, event: string, d: { targetId?: string; detail: Record<string, unknown> }) => { audits.push({ orgId, event, ...d }); } });
  return { purger, storage, released, audits };
}

test("borra del almacenamiento todos los archivos del cliente, libera el espacio y audita CLIENT_PURGED", async () => {
  const { purger, storage, released, audits } = setup();
  assert.deepEqual(await purger.purgeClientMedia("o1", "c1"), { deletedMedia: 2 });
  assert.deepEqual(await storage.list("social/o1/c1/"), []);
  assert.deepEqual(released.sort(), ["m1", "m2"]);
  assert.equal(audits.length, 1);
  assert.equal(audits[0].event, "CLIENT_PURGED");
  assert.equal(audits[0].detail.deletedMedia, 2);
  assert.ok(!JSON.stringify(audits).toLowerCase().includes("token"));
});

test("no toca archivos de otro cliente ni de otra organización", async () => {
  const { purger, storage } = setup();
  await purger.purgeClientMedia("o1", "c1");
  assert.equal((await storage.list("social/o1/c2/")).length, 1);
  assert.equal((await storage.list("social/o2/c1/")).length, 1);
  assert.equal((await storage.list("social/o1/c10/")).length, 1, "c10 no es c1");
});

test("también borra archivos sin fila en la base que queden bajo el prefijo del cliente", async () => {
  const { purger, storage } = setup({ extraKeys: ["social/o1/c1/huerfano.jpg"] });
  assert.deepEqual(await purger.purgeClientMedia("o1", "c1"), { deletedMedia: 3 });
  assert.deepEqual(await storage.list("social/o1/c1/"), []);
});

test("almacenamiento caído: lanza StoragePurgeError con mensaje claro y no libera espacio ni audita", async () => {
  const { purger, released, audits } = setup({ failDelete: true });
  await assert.rejects(() => purger.purgeClientMedia("o1", "c1"), (e: Error) => e instanceof StoragePurgeError && /almacenamiento/i.test(e.message));
  assert.deepEqual(released, []);
  assert.equal(audits.length, 0);
});

test("cliente sin medios: no falla, devuelve 0 y no audita", async () => {
  const { purger, audits } = setup({ rows: [] });
  assert.deepEqual(await purger.purgeClientMedia("o1", "c1"), { deletedMedia: 0 });
  assert.equal(audits.length, 0);
});

test("un fallo a mitad libera solo lo ya borrado y aborta (el reintento termina el trabajo)", async () => {
  const storage = new MemoryStorage();
  storage.put("social/o1/c1/a.jpg", Buffer.alloc(1), "image/jpeg");
  storage.put("social/o1/c1/b.jpg", Buffer.alloc(1), "image/jpeg");
  const realDelete = storage.delete.bind(storage);
  let n = 0;
  storage.delete = async (k: string) => { if (++n === 2) throw new Error("caído"); return realDelete(k); };
  const released: string[] = [];
  const rows = [{ id: "m1", r2Key: "social/o1/c1/a.jpg" }, { id: "m2", r2Key: "social/o1/c1/b.jpg" }];
  const purger = new ClientPurger({ db: { async activeMedia() { return rows; } }, storage, quota: { async release(_o: string, id: string) { released.push(id); } }, audit: async () => {} });
  await assert.rejects(() => purger.purgeClientMedia("o1", "c1"), StoragePurgeError);
  assert.deepEqual(released, ["m1"]);
});

test("si falla el listado o la liberación de cuota también se aborta con StoragePurgeError", async () => {
  const a = setup();
  a.storage.list = async () => { throw new Error("caído"); };
  await assert.rejects(() => a.purger.purgeClientMedia("o1", "c1"), StoragePurgeError);
  const storage = new MemoryStorage();
  storage.put("social/o1/c1/a.jpg", Buffer.alloc(1), "image/jpeg");
  const purger = new ClientPurger({ db: { async activeMedia() { return [{ id: "m1", r2Key: "social/o1/c1/a.jpg" }]; } }, storage, quota: { async release() { throw new Error("bd"); } }, audit: async () => {} });
  await assert.rejects(() => purger.purgeClientMedia("o1", "c1"), StoragePurgeError);
});

test("un reintento tras un fallo a mitad termina el trabajo y deja el prefijo vacío", async () => {
  const storage = new MemoryStorage();
  storage.put("social/o1/c1/a.jpg", Buffer.alloc(1), "image/jpeg");
  storage.put("social/o1/c1/b.jpg", Buffer.alloc(1), "image/jpeg");
  const realDelete = storage.delete.bind(storage);
  let fail = true;
  storage.delete = async (k: string) => { if (fail && k.endsWith("b.jpg")) throw new Error("caído"); return realDelete(k); };
  const live = [{ id: "m1", r2Key: "social/o1/c1/a.jpg" }, { id: "m2", r2Key: "social/o1/c1/b.jpg" }];
  const released: string[] = [];
  const purger = new ClientPurger({ db: { async activeMedia() { return live.filter((m) => !released.includes(m.id)); } }, storage, quota: { async release(_o: string, id: string) { released.push(id); } }, audit: async () => {} });
  await assert.rejects(() => purger.purgeClientMedia("o1", "c1"), StoragePurgeError);
  fail = false;
  await purger.purgeClientMedia("o1", "c1");
  assert.deepEqual(released.sort(), ["m1", "m2"], "sin doble liberación");
  assert.deepEqual(await storage.list("social/o1/c1/"), []);
});
