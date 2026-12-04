import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { Reconcile } from "./reconcile.ts";
// @ts-expect-error node --test carga el .ts directo
import { MemoryStorage } from "./storage/memory.ts";

const NOW = new Date("2026-12-10T12:00:00Z");
const H = 3_600_000;
const OLD = new Date(NOW.getTime() - 30 * H);
const RECENT = new Date(NOW.getTime() - 2 * H);
type Row = { id: string; orgId: string; r2Key: string; bytes: number; deletedAt: Date | null; createdAt: Date; live: boolean };
const key = (id: string, org = "o1") => `social/${org}/c1/${id}.jpg`;

function setup(rows: Row[], opts: { maxDeletes?: number } = {}) {
  const storage = new MemoryStorage();
  const released: string[] = [];
  const audits: { orgId: string; event: string; detail: Record<string, unknown> }[] = [];
  const errors: string[] = [];
  const db = {
    async rowsByKeys(keys: string[]) {
      return rows.filter((r) => keys.includes(r.r2Key)).map((r) => ({ id: r.id, orgId: r.orgId, r2Key: r.r2Key, deletedAt: r.deletedAt }));
    },
    async unattachedRows(cutoff: Date, limit: number) {
      return rows.filter((r) => r.deletedAt === null && !r.live && r.createdAt < cutoff).slice(0, limit).map((r) => ({ id: r.id, orgId: r.orgId, r2Key: r.r2Key, bytes: r.bytes }));
    },
  };
  const rec = new Reconcile({
    db,
    storage,
    release: async (_o: string, id: string) => { released.push(id); const r = rows.find((x) => x.id === id); if (r) r.deletedAt = NOW; },
    audit: async (orgId: string, event: string, d: { detail: Record<string, unknown> }) => { audits.push({ orgId, event, detail: d.detail }); },
    now: () => NOW,
    maxDeletes: opts.maxDeletes,
    onError: (w: string) => errors.push(w),
  });
  return { rec, storage, released, audits, errors, rows };
}
const R = (id: string, over: Partial<Row> = {}): Row => ({ id, orgId: "o1", r2Key: key(id), bytes: 10, deletedAt: null, createdAt: OLD, live: false, ...over });

test("borra un archivo sin registro y de más de 24 h, corrige el conteo y lo audita", async () => {
  const { rec, storage, audits } = setup([]);
  storage.put(key("huerfano"), Buffer.alloc(100), "image/jpeg", OLD);
  const r = await rec.run();
  assert.equal(r.deleted, 1);
  assert.equal(r.freedBytes, 100);
  assert.equal(storage.objects.size, 0);
  assert.equal(audits.length, 1);
  assert.equal(audits[0].event, "STORAGE_RECONCILED");
  assert.equal(audits[0].orgId, "o1");
});

test("conserva el archivo de una publicación vigente y el que aún no cumple 24 h", async () => {
  const { rec, storage } = setup([R("vigente", { live: true })]);
  storage.put(key("vigente"), Buffer.alloc(10), "image/jpeg", OLD);
  storage.put(key("reciente"), Buffer.alloc(10), "image/jpeg", RECENT);
  const r = await rec.run();
  assert.equal(r.deleted, 0);
  assert.equal(storage.objects.size, 2);
});

test("un archivo cuyo registro ya se dio de baja (quedó de sobra) se borra", async () => {
  const { rec, storage } = setup([R("sobra", { deletedAt: OLD })]);
  storage.put(key("sobra"), Buffer.alloc(10), "image/jpeg", OLD);
  assert.equal((await rec.run()).deleted, 1);
});

test("sin fecha conocida no se borra nada: nunca se supone que es antiguo", async () => {
  const { rec, storage } = setup([]);
  storage.put(key("x"), Buffer.alloc(10), "image/jpeg", OLD);
  storage.list = async () => [{ key: key("x"), bytes: 10, lastModified: null as Date | null }] as { key: string; bytes: number; lastModified: Date }[];
  assert.equal((await rec.run()).deleted, 0);
  assert.equal(storage.objects.size, 1);
});

test("claves con otra forma no se tocan aunque no tengan registro", async () => {
  const { rec, storage } = setup([]);
  storage.put("social/raro.jpg", Buffer.alloc(10), "image/jpeg", OLD);
  storage.put("social/o1/solo-dos-niveles.jpg", Buffer.alloc(10), "image/jpeg", OLD);
  assert.equal((await rec.run()).deleted, 0);
  assert.equal(storage.objects.size, 2);
});

test("si el listado falla, no se borra nada y el error sale", async () => {
  const { rec, storage } = setup([]);
  storage.put(key("a"), Buffer.alloc(10), "image/jpeg", OLD);
  storage.list = async () => { throw new Error("R2 caído"); };
  await assert.rejects(() => rec.run(), /R2 caído/);
  assert.equal(storage.objects.size, 1);
});

test("si no se puede borrar uno, sigue con los demás y lo reporta", async () => {
  const { rec, storage, errors } = setup([]);
  storage.put(key("a"), Buffer.alloc(10), "image/jpeg", OLD);
  storage.put(key("b"), Buffer.alloc(10), "image/jpeg", OLD);
  const del = storage.delete.bind(storage);
  storage.delete = async (k: string) => { if (k === key("a")) throw new Error("no"); return del(k); };
  const r = await rec.run();
  assert.equal(r.deleted, 1);
  assert.deepEqual(errors, ["delete"]);
  assert.ok(storage.objects.has(key("a")));
});

test("tope de borrados por pasada: lo demás queda para la siguiente y se avisa", async () => {
  const { rec, storage } = setup([], { maxDeletes: 2 });
  for (const id of ["a", "b", "c"]) storage.put(key(id), Buffer.alloc(10), "image/jpeg", OLD);
  const r = await rec.run();
  assert.deepEqual({ deleted: r.deleted, remaining: r.remaining }, { deleted: 2, remaining: true });
  const next = await rec.run();
  assert.deepEqual({ deleted: next.deleted, remaining: next.remaining }, { deleted: 1, remaining: false });
});

test("un registro sin archivo, sin publicación y de más de 24 h libera su espacio; con archivo no", async () => {
  const { rec, storage, released, audits } = setup([R("sinarchivo"), R("conarchivo"), R("reciente", { createdAt: RECENT }), R("vigente", { live: true })]);
  storage.put(key("conarchivo"), Buffer.alloc(10), "image/jpeg", RECENT);
  const r = await rec.run();
  assert.equal(r.released, 1);
  assert.deepEqual(released, ["sinarchivo"]);
  assert.equal(audits.filter((a) => a.event === "STORAGE_RECONCILED").length, 1);
});

test("es idempotente: la segunda pasada no encuentra nada", async () => {
  const { rec, storage } = setup([R("sinarchivo")]);
  storage.put(key("huerfano"), Buffer.alloc(10), "image/jpeg", OLD);
  await rec.run();
  const again = await rec.run();
  assert.deepEqual({ deleted: again.deleted, released: again.released }, { deleted: 0, released: 0 });
});

test("si la auditoría falla, el borrado ya hecho se mantiene y se reporta", async () => {
  const { rec, storage, errors } = setup([]);
  storage.put(key("a"), Buffer.alloc(10), "image/jpeg", OLD);
  (rec as unknown as { d: { audit: () => Promise<void> } }).d.audit = async () => { throw new Error("bd"); };
  assert.equal((await rec.run()).deleted, 1);
  assert.deepEqual(errors, ["audit"]);
  assert.equal(storage.objects.size, 0);
});
