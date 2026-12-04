import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error: node --test carga el .ts directo
import { MediaService } from "./media-service.ts";
import type { AbandonedCandidate, MediaDb, MediaQuota, MediaRecord } from "./media-service.ts";
// @ts-expect-error: node --test carga el .ts directo
import { MemoryStorage } from "./storage/memory.ts";

const NOW = new Date("2026-12-10T12:00:00Z");
const H = 3600 * 1000;
const MB = 1024 * 1024;

function png(width: number, height: number): Buffer {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b, 0);
  b.writeUInt32BE(13, 8);
  b.write("IHDR", 12, "ascii");
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
}
function jpeg(width: number, height: number, pad = 0): Buffer {
  const sof = Buffer.from([0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, 0x03, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), sof, Buffer.alloc(pad)]);
}

class FakeDb implements MediaDb {
  media = new Map<string, MediaRecord & { organizationId: string }>();
  clients = new Set(["o1:c1"]);
  accounts: { id: string; org: string; client: string; network: "INSTAGRAM" | "FACEBOOK" }[] = [
    { id: "ig1", org: "o1", client: "c1", network: "INSTAGRAM" },
    { id: "fb1", org: "o1", client: "c1", network: "FACEBOOK" },
    { id: "igX", org: "o2", client: "cX", network: "INSTAGRAM" },
  ];
  deletedPosts: string[] = [];
  async findClient(orgId: string, clientId: string) {
    return this.clients.has(`${orgId}:${clientId}`) ? { id: clientId } : null;
  }
  async findAccounts(orgId: string, clientId: string, ids: string[]) {
    return this.accounts.filter((a) => a.org === orgId && a.client === clientId && ids.includes(a.id)).map((a) => ({ id: a.id, network: a.network }));
  }
  async findMedia(orgId: string, mediaId: string) {
    const m = this.media.get(mediaId);
    return m && m.organizationId === orgId ? m : null;
  }
  async confirmMedia(mediaId: string, d: { bytes: number; width: number | null; height: number | null; at: Date; durationSec?: number | null }) {
    const m = this.media.get(mediaId)!;
    Object.assign(m, { bytes: d.bytes, width: d.width, height: d.height, confirmedAt: d.at, durationSec: d.durationSec ?? null });
  }
  async listAbandonedCandidates(orgId: string, cutoff: Date, take: number): Promise<AbandonedCandidate[]> {
    return [...this.media.values()]
      .filter((m) => m.organizationId === orgId && m.deletedAt === null && m.createdAt < cutoff && (m.postId === null || m.postStatus === "DRAFT"))
      .slice(0, take);
  }
  async retainedBytes(orgId: string) {
    return [...this.media.values()].filter((m) => m.organizationId === orgId && m.deletedAt === null && m.postId !== null).reduce((a, m) => a + m.bytes, 0);
  }
  async deleteDraftPost(_orgId: string, postId: string) {
    this.deletedPosts.push(postId);
  }
}

class FakeQuota implements MediaQuota {
  db: FakeDb;
  max: number;
  constructor(db: FakeDb, max = 100 * MB) {
    this.db = db;
    this.max = max;
  }
  released: string[] = [];
  private seq = 0;
  private used(org: string) {
    return [...this.db.media.values()].filter((m) => m.organizationId === org && m.deletedAt === null).reduce((a, m) => a + m.bytes, 0);
  }
  async reserve(i: { orgId: string; contentClientId: string; r2Key: string; url: string; contentType: string; bytes: number }) {
    const used = this.used(i.orgId);
    if (used + i.bytes > this.max) return { ok: false as const, free: Math.max(0, this.max - used), retainedBy: [{ postId: "p9", bytes: used }] };
    const id = `m${++this.seq}`;
    this.db.media.set(id, { id, organizationId: i.orgId, contentClientId: i.contentClientId, r2Key: i.r2Key, bytes: i.bytes, contentType: i.contentType, width: null, height: null, postId: null, postStatus: null, createdAt: NOW, confirmedAt: null, deletedAt: null });
    return { ok: true as const, mediaId: id };
  }
  async release(_org: string, mediaId: string) {
    const m = this.db.media.get(mediaId);
    if (m && !m.deletedAt) {
      m.deletedAt = NOW;
      this.released.push(mediaId);
    }
  }
  async getUsage(org: string) {
    const used = this.used(org);
    return { used, max: this.max, percent: (used / this.max) * 100 };
  }
}

function setup(max?: number) {
  const db = new FakeDb();
  const storage = new MemoryStorage();
  const quota = new FakeQuota(db, max);
  const errors: string[] = [];
  let n = 0;
  const svc = new MediaService({ db, storage, quota, publicBaseUrl: "https://media.noxthy.co", now: () => NOW, newId: () => `id${++n}`, onError: (w: string) => errors.push(w) });
  return { db, storage, quota, svc, errors };
}
const presignReq = (over: Record<string, unknown> = {}) => ({ orgId: "o1", clientId: "c1", contentType: "image/jpeg", bytes: 2 * MB, accountIds: ["ig1", "fb1"], ...over });

test("presign: reserva, firma una URL de subida y devuelve libre y usado", async () => {
  const { svc, storage, db } = setup();
  const r = await svc.presign(presignReq());
  assert.equal(r.status, 200);
  const b = r.body as { mediaId: string; uploadUrl: string; headers: Record<string, string>; free: number; used: number };
  assert.equal(b.used, 2 * MB);
  assert.equal(b.free, 98 * MB);
  assert.equal(b.headers["content-type"], "image/jpeg");
  assert.ok(b.uploadUrl.startsWith("memory://upload/"));
  const m = db.media.get(b.mediaId)!;
  assert.ok(m.r2Key.startsWith("social/o1/c1/") && m.r2Key.endsWith(".jpg"), m.r2Key);
  assert.equal(storage.objects.size, 0, "nada se sube aún");
});

test("presign: PNG con Instagram → 422 de formato sin reservar ni tocar el almacenamiento", async () => {
  const { svc, db } = setup();
  const r = await svc.presign(presignReq({ contentType: "image/png" }));
  assert.equal(r.status, 422);
  assert.equal((r.body as { code: string }).code, "format");
  assert.equal(db.media.size, 0);
});

test("presign: PNG solo con Facebook sí; 9 MB JPEG con Instagram → 422 de peso", async () => {
  const { svc } = setup();
  assert.equal((await svc.presign(presignReq({ contentType: "image/png", accountIds: ["fb1"] }))).status, 200);
  const r = await svc.presign(presignReq({ bytes: 9 * MB }));
  assert.equal(r.status, 422);
  assert.equal((r.body as { code: string }).code, "size");
});

test("presign: cliente o cuentas de otra organización o cliente → 404 sin pistas", async () => {
  const { svc, db } = setup();
  assert.equal((await svc.presign(presignReq({ orgId: "o2" }))).status, 404);
  assert.equal((await svc.presign(presignReq({ accountIds: ["igX"] }))).status, 404);
  assert.equal((await svc.presign(presignReq({ accountIds: ["ig1", "no-existe"] }))).status, 404);
  assert.equal((await svc.presign(presignReq({ accountIds: [] }))).status, 422);
  assert.equal(db.media.size, 0);
});

test("presign: sobre el tope → 409 con libre y retenedores, sin firmar nada", async () => {
  const { svc } = setup(3 * MB);
  assert.equal((await svc.presign(presignReq({ bytes: 2 * MB }))).status, 200);
  const r = await svc.presign(presignReq({ bytes: 2 * MB }));
  assert.equal(r.status, 409);
  const b = r.body as { code: string; free: number; retainedBy: unknown[] };
  assert.equal(b.code, "quota");
  assert.equal(b.free, 1 * MB);
  assert.equal(b.retainedBy.length, 1);
});

test("presign: si falla la firma del almacenamiento se libera la reserva", async () => {
  const { svc, storage, db, quota } = setup();
  storage.presignPut = async () => {
    throw new Error("R2 caído");
  };
  const r = await svc.presign(presignReq());
  assert.equal(r.status, 502);
  assert.equal(quota.released.length, 1);
  assert.equal([...db.media.values()].filter((m) => !m.deletedAt).length, 0);
});

async function uploaded(over: { data?: Buffer; contentType?: string; declared?: number } = {}) {
  const ctx = setup();
  const r = await ctx.svc.presign(presignReq({ bytes: over.declared ?? (over.data?.length ?? 2 * MB), contentType: over.contentType ?? "image/jpeg" }));
  const mediaId = (r.body as { mediaId: string }).mediaId;
  const key = ctx.db.media.get(mediaId)!.r2Key;
  if (over.data) ctx.storage.put(key, over.data, over.contentType ?? "image/jpeg");
  return { ...ctx, mediaId, key };
}

test("confirm: lee las dimensiones, guarda y responde", async () => {
  const data = jpeg(1080, 1350, 5000);
  const { svc, mediaId, db } = await uploaded({ data });
  const r = await svc.confirm({ orgId: "o1", mediaId, accountIds: ["ig1", "fb1"] });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { width: 1080, height: 1350, bytes: data.length });
  assert.equal(db.media.get(mediaId)!.confirmedAt?.getTime(), NOW.getTime());
});

test("confirm es idempotente: la segunda llamada devuelve lo mismo sin volver a leer", async () => {
  const { svc, mediaId, storage } = await uploaded({ data: jpeg(1080, 1080, 100) });
  await svc.confirm({ orgId: "o1", mediaId, accountIds: ["ig1"] });
  storage.getRange = async () => {
    throw new Error("no debería leer otra vez");
  };
  const again = await svc.confirm({ orgId: "o1", mediaId, accountIds: ["ig1"] });
  assert.equal(again.status, 200);
  assert.equal((again.body as { width: number }).width, 1080);
});

test("confirm: sin archivo subido → 409 y la fila se conserva", async () => {
  const { svc, mediaId, db } = await uploaded();
  const r = await svc.confirm({ orgId: "o1", mediaId, accountIds: ["ig1"] });
  assert.equal(r.status, 409);
  assert.equal(db.media.get(mediaId)!.deletedAt, null);
});

test("confirm: proporción fuera de rango para Instagram → 422, borra el archivo y libera", async () => {
  const { svc, mediaId, storage, key, quota } = await uploaded({ data: jpeg(1080, 1920, 100) });
  const r = await svc.confirm({ orgId: "o1", mediaId, accountIds: ["ig1"] });
  assert.equal(r.status, 422);
  assert.equal((r.body as { code: string }).code, "ratio");
  assert.equal(await storage.head(key), null);
  assert.deepEqual(quota.released, [mediaId]);
});

test("confirm: la misma imagen 9:16 solo con Facebook se acepta", async () => {
  const { svc, mediaId } = await uploaded({ data: jpeg(1080, 1920, 100) });
  assert.equal((await svc.confirm({ orgId: "o1", mediaId, accountIds: ["fb1"] })).status, 200);
});

test("confirm: archivo que no es una imagen legible → 422 unreadable, borra y libera", async () => {
  const { svc, mediaId, storage, key } = await uploaded({ data: Buffer.from("esto no es una imagen") });
  const r = await svc.confirm({ orgId: "o1", mediaId, accountIds: ["fb1"] });
  assert.equal(r.status, 422);
  assert.equal((r.body as { code: string }).code, "unreadable");
  assert.equal(await storage.head(key), null);
});

test("confirm: el contenido real no coincide con el tipo declarado → 422 de formato", async () => {
  const { svc, mediaId, storage, key } = await uploaded({ data: png(1080, 1080), contentType: "image/jpeg" });
  const r = await svc.confirm({ orgId: "o1", mediaId, accountIds: ["fb1"] });
  assert.equal(r.status, 422);
  assert.equal((r.body as { code: string }).code, "format");
  assert.equal(await storage.head(key), null);
});

test("confirm: pesa más de lo declarado → rechaza, borra y libera; pesa menos → corrige los bytes", async () => {
  const big = jpeg(1080, 1080, 5000);
  const a = await uploaded({ data: big, declared: 1000 });
  const r = await a.svc.confirm({ orgId: "o1", mediaId: a.mediaId, accountIds: ["ig1"] });
  assert.equal(r.status, 422);
  assert.equal((r.body as { code: string }).code, "size");
  assert.equal(await a.storage.head(a.key), null);
  const small = jpeg(1080, 1080, 10);
  const b = await uploaded({ data: small, declared: 4000 });
  const ok = await b.svc.confirm({ orgId: "o1", mediaId: b.mediaId, accountIds: ["ig1"] });
  assert.equal(ok.status, 200);
  assert.equal(b.db.media.get(b.mediaId)!.bytes, small.length);
});

test("confirm: medio de otra organización → 404; cuentas ajenas → 404", async () => {
  const { svc, mediaId } = await uploaded({ data: jpeg(1080, 1080, 10) });
  assert.equal((await svc.confirm({ orgId: "o2", mediaId, accountIds: ["ig1"] })).status, 404);
  assert.equal((await svc.confirm({ orgId: "o1", mediaId, accountIds: ["igX"] })).status, 404);
});

test("discard: borra el archivo, libera el espacio y elimina el borrador asociado", async () => {
  const { svc, mediaId, storage, key, quota, db } = await uploaded({ data: jpeg(1080, 1080, 10) });
  Object.assign(db.media.get(mediaId)!, { postId: "p1", postStatus: "DRAFT" });
  const r = await svc.discard({ orgId: "o1", mediaId });
  assert.deepEqual(r, { status: 200, body: { ok: true } });
  assert.equal(await storage.head(key), null);
  assert.deepEqual(quota.released, [mediaId]);
  assert.deepEqual(db.deletedPosts, ["p1"]);
});

test("discard: un post ya en curso o publicado no se descarta (409); otra organización → 404", async () => {
  const { svc, mediaId, db, storage, key } = await uploaded({ data: jpeg(1080, 1080, 10) });
  Object.assign(db.media.get(mediaId)!, { postId: "p1", postStatus: "PARTIAL" });
  assert.equal((await svc.discard({ orgId: "o1", mediaId })).status, 409);
  assert.ok(await storage.head(key));
  assert.equal((await svc.discard({ orgId: "o2", mediaId })).status, 404);
});

test("discard: si el almacenamiento falla, la fila no se libera y responde 502", async () => {
  const { svc, mediaId, storage, quota } = await uploaded({ data: jpeg(1080, 1080, 10) });
  storage.failDelete = true;
  const r = await svc.discard({ orgId: "o1", mediaId });
  assert.equal(r.status, 502);
  assert.deepEqual(quota.released, []);
});

test("limpieza perezosa: borra subidas de más de 24 h sin publicar y baja el uso; respeta las recientes y las que tienen un post en curso", async () => {
  const { svc, db, storage, quota } = setup();
  const mk = (id: string, ageH: number, postId: string | null, postStatus: string | null) => {
    const key = `social/o1/c1/${id}.jpg`;
    db.media.set(id, { id, organizationId: "o1", contentClientId: "c1", r2Key: key, bytes: MB, contentType: "image/jpeg", width: null, height: null, postId, postStatus, createdAt: new Date(NOW.getTime() - ageH * H), confirmedAt: null, deletedAt: null });
    storage.put(key, Buffer.alloc(10), "image/jpeg");
  };
  mk("old", 25, null, null);
  mk("oldDraft", 30, "p1", "DRAFT");
  mk("fresh", 2, null, null);
  mk("busy", 50, "p2", "PARTIAL");
  assert.equal(await svc.cleanupAbandoned("o1"), 2);
  assert.deepEqual(quota.released.sort(), ["old", "oldDraft"]);
  assert.equal(await storage.head("social/o1/c1/old.jpg"), null);
  assert.ok(await storage.head("social/o1/c1/fresh.jpg"));
  assert.ok(await storage.head("social/o1/c1/busy.jpg"));
});

test("limpieza: si borrar un archivo falla, ese no se libera y los demás sí", async () => {
  const { svc, db, storage, quota, errors } = setup();
  for (const id of ["a", "b"]) {
    db.media.set(id, { id, organizationId: "o1", contentClientId: "c1", r2Key: `social/o1/c1/${id}.jpg`, bytes: MB, contentType: "image/jpeg", width: null, height: null, postId: null, postStatus: null, createdAt: new Date(NOW.getTime() - 48 * H), confirmedAt: null, deletedAt: null });
    storage.put(`social/o1/c1/${id}.jpg`, Buffer.alloc(1), "image/jpeg");
  }
  const original = storage.delete.bind(storage);
  storage.delete = async (k: string) => {
    if (k.endsWith("a.jpg")) throw new Error("fallo");
    return original(k);
  };
  assert.equal(await svc.cleanupAbandoned("o1"), 1);
  assert.deepEqual(quota.released, ["b"]);
  assert.ok(errors.includes("cleanup"));
});

test("usage: ejecuta la limpieza perezosa y devuelve uso, tope, porcentaje y retenido", async () => {
  const { svc, db, storage } = setup();
  db.media.set("old", { id: "old", organizationId: "o1", contentClientId: "c1", r2Key: "social/o1/c1/old.jpg", bytes: 10 * MB, contentType: "image/jpeg", width: null, height: null, postId: null, postStatus: null, createdAt: new Date(NOW.getTime() - 26 * H), confirmedAt: null, deletedAt: null });
  storage.put("social/o1/c1/old.jpg", Buffer.alloc(1), "image/jpeg");
  db.media.set("kept", { id: "kept", organizationId: "o1", contentClientId: "c1", r2Key: "social/o1/c1/kept.jpg", bytes: 4 * MB, contentType: "image/jpeg", width: null, height: null, postId: "p1", postStatus: "PARTIAL", createdAt: NOW, confirmedAt: NOW, deletedAt: null });
  const r = await svc.usage("o1");
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { used: 4 * MB, max: 100 * MB, percent: 4, retained: 4 * MB });
  assert.equal(await storage.head("social/o1/c1/old.jpg"), null);
});

test("presign: si el tope está lleno de subidas abandonadas, la limpieza previa libera espacio y la subida cabe", async () => {
  const { svc, db, storage } = setup(3 * MB);
  db.media.set("old", { id: "old", organizationId: "o1", contentClientId: "c1", r2Key: "social/o1/c1/old.jpg", bytes: 3 * MB, contentType: "image/jpeg", width: null, height: null, postId: null, postStatus: null, createdAt: new Date(NOW.getTime() - 25 * H), confirmedAt: null, deletedAt: null });
  storage.put("social/o1/c1/old.jpg", Buffer.alloc(1), "image/jpeg");
  const r = await svc.presign(presignReq({ bytes: 2 * MB }));
  assert.equal(r.status, 200);
  assert.equal(await storage.head("social/o1/c1/old.jpg"), null);
});

function jpegManyApp(width: number, height: number, totalPrefix: number): Buffer {
  const parts: Buffer[] = [Buffer.from([0xff, 0xd8])];
  let left = totalPrefix;
  while (left > 0) {
    const n = Math.min(60000, left);
    parts.push(Buffer.from([0xff, 0xe1, (n + 2) >> 8, (n + 2) & 0xff]), Buffer.alloc(n));
    left -= n;
  }
  parts.push(Buffer.from([0xff, 0xc0, 0x00, 0x11, 0x08, height >> 8, height & 0xff, width >> 8, width & 0xff, 0x03, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
  return Buffer.concat(parts);
}

test("confirm exige accountIds: sin ellos no se salta la validación por red (422, nada se borra)", async () => {
  const { svc, mediaId, storage, key } = await uploaded({ data: jpeg(1080, 1920, 100) });
  for (const body of [{ orgId: "o1", mediaId }, { orgId: "o1", mediaId, accountIds: [] }]) {
    const r = await svc.confirm(body);
    assert.equal(r.status, 422);
    assert.equal((r.body as { code: string }).code, "accounts");
  }
  assert.ok(await storage.head(key), "el archivo sigue ahí: el usuario puede reintentar con cuentas");
});

test("confirm sobre un medio ya confirmado vuelve a validar contra las cuentas pedidas", async () => {
  const { svc, mediaId, storage, key, quota } = await uploaded({ data: jpeg(1080, 1920, 100) });
  assert.equal((await svc.confirm({ orgId: "o1", mediaId, accountIds: ["fb1"] })).status, 200);
  const r = await svc.confirm({ orgId: "o1", mediaId, accountIds: ["ig1"] });
  assert.equal(r.status, 422);
  assert.equal((r.body as { code: string }).code, "ratio");
  assert.equal(await storage.head(key), null);
  assert.deepEqual(quota.released, [mediaId]);
});

test("confirm: un JPEG con más de 256 KB de metadatos antes del marcador SOF se lee bien", async () => {
  const { svc, mediaId } = await uploaded({ data: jpegManyApp(1080, 1080, 300_000) });
  const r = await svc.confirm({ orgId: "o1", mediaId, accountIds: ["ig1"] });
  assert.equal(r.status, 200);
  assert.equal((r.body as { width: number }).width, 1080);
});

test("confirm: un archivo vacío (0 bytes) responde 422 sin pedir un rango inválido", async () => {
  const { svc, mediaId, storage, key } = await uploaded({ data: Buffer.alloc(0), declared: 1000 });
  const r = await svc.confirm({ orgId: "o1", mediaId, accountIds: ["ig1"] });
  assert.equal(r.status, 422);
  assert.equal((r.body as { code: string }).code, "unreadable");
  assert.equal(await storage.head(key), null);
});

test("la limpieza perezosa también elimina el borrador cuya imagen abandonada borró", async () => {
  const { svc, db, storage } = setup();
  db.media.set("d", { id: "d", organizationId: "o1", contentClientId: "c1", r2Key: "social/o1/c1/d.jpg", bytes: MB, contentType: "image/jpeg", width: null, height: null, postId: "pD", postStatus: "DRAFT", createdAt: new Date(NOW.getTime() - 30 * H), confirmedAt: null, deletedAt: null });
  storage.put("social/o1/c1/d.jpg", Buffer.alloc(1), "image/jpeg");
  assert.equal(await svc.cleanupAbandoned("o1"), 1);
  assert.deepEqual(db.deletedPosts, ["pD"]);
});

// ───────────── Fase 2: video, historias y carrusel (T109) ─────────────
function mp4(pad = 5000): Buffer {
  return Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from("ftypisom", "ascii"), Buffer.alloc(pad)]);
}
const videoReq = (over: Record<string, unknown> = {}) => presignReq({ contentType: "video/mp4", bytes: 20 * MB, accountIds: ["ig1"], postKind: "REEL", durationSec: 30, width: 1080, height: 1920, ...over });

test("presign de video: un Reel de 30 s reserva con extensión mp4 y firma con el tipo de video", async () => {
  const { svc, db } = setup(500 * MB);
  const r = await svc.presign(videoReq());
  assert.equal(r.status, 200);
  const b = r.body as { mediaId: string; headers: Record<string, string> };
  assert.equal(b.headers["content-type"], "video/mp4");
  assert.ok(db.media.get(b.mediaId)!.r2Key.endsWith(".mp4"));
});

test("presign de video: un tipo que no es MP4 ni MOV se rechaza antes de reservar", async () => {
  const { svc, db } = setup(500 * MB);
  const r = await svc.presign(videoReq({ contentType: "video/webm" }));
  assert.equal(r.status, 422);
  assert.equal((r.body as { code: string }).code, "format");
  assert.equal(db.media.size, 0);
});

test("presign de video: más largo que el tope de Instagram → 422 de duración, sin reservar", async () => {
  const { svc, db } = setup(500 * MB);
  const r = await svc.presign(videoReq({ durationSec: 16 * 60 }));
  assert.equal(r.status, 422);
  assert.equal((r.body as { code: string }).code, "duration");
  assert.equal(db.media.size, 0);
});

test("presign de video: sobre 300 MB en un Reel de Instagram → 422 de peso aunque quepa en el espacio", async () => {
  const { svc, db } = setup(2000 * MB);
  const r = await svc.presign(videoReq({ bytes: 301 * MB }));
  assert.equal(r.status, 422);
  assert.equal((r.body as { code: string }).code, "size");
  assert.equal(db.media.size, 0);
});

test("presign: una imagen en un Reel y un video en una publicación de imagen se rechazan", async () => {
  const { svc, db } = setup(500 * MB);
  assert.equal((await svc.presign(videoReq({ contentType: "image/jpeg", bytes: 2 * MB }))).status, 422);
  assert.equal((await svc.presign(videoReq({ postKind: "POST" }))).status, 422);
  assert.equal(db.media.size, 0);
});

test("presign de historia con imagen: Instagram solo acepta JPEG", async () => {
  const { svc } = setup();
  const png = await svc.presign(presignReq({ contentType: "image/png", accountIds: ["ig1"], postKind: "STORY" }));
  assert.equal(png.status, 422);
  assert.equal((await svc.presign(presignReq({ accountIds: ["ig1"], postKind: "STORY" }))).status, 200);
});

async function uploadedVideo(over: { data?: Buffer; declared?: number; durationSec?: number | null } = {}) {
  const ctx = setup(500 * MB);
  const data = over.data ?? mp4();
  const r = await ctx.svc.presign(videoReq({ bytes: over.declared ?? data.length, durationSec: over.durationSec === null ? undefined : over.durationSec ?? 30 }));
  assert.equal(r.status, 200);
  const mediaId = (r.body as { mediaId: string }).mediaId;
  ctx.storage.put(ctx.db.media.get(mediaId)!.r2Key, data, "video/mp4");
  return { ...ctx, mediaId, data };
}
const confirmVideo = (mediaId: string, over: { durationSec?: number } = {}) => ({ orgId: "o1", mediaId, accountIds: ["ig1"], postKind: "REEL" as const, width: 1080, height: 1920, durationSec: 30, ...over });

test("confirm de video: el tipo sale de la cabecera del archivo y guarda la duración", async () => {
  const { svc, mediaId, db, data } = await uploadedVideo();
  const r = await svc.confirm(confirmVideo(mediaId));
  assert.equal(r.status, 200);
  assert.deepEqual(r.body, { width: 1080, height: 1920, bytes: data.length, durationSec: 30 });
  assert.equal(db.media.get(mediaId)!.durationSec, 30);
  assert.equal(db.media.get(mediaId)!.confirmedAt?.getTime(), NOW.getTime());
});

test("confirm de video: un archivo que dice ser MP4 pero no lo es se borra y libera el espacio", async () => {
  const { svc, mediaId, quota } = await uploadedVideo({ data: Buffer.alloc(6000, 7) });
  const r = await svc.confirm(confirmVideo(mediaId));
  assert.equal(r.status, 422);
  assert.equal((r.body as { code: string }).code, "format");
  assert.deepEqual(quota.released, [mediaId]);
});

test("confirm de video: si el archivo pesa más de lo declarado se descarta", async () => {
  const { svc, mediaId, quota } = await uploadedVideo({ declared: 1000 });
  const r = await svc.confirm(confirmVideo(mediaId));
  assert.equal(r.status, 422);
  assert.equal((r.body as { code: string }).code, "size");
  assert.deepEqual(quota.released, [mediaId]);
});

test("confirm de video: sin duración legible para un Reel → 422 y se descarta", async () => {
  const { svc, mediaId, quota } = await uploadedVideo();
  const r = await svc.confirm(confirmVideo(mediaId, { durationSec: undefined }));
  assert.equal(r.status, 422);
  assert.equal((r.body as { code: string }).code, "unreadable");
  assert.deepEqual(quota.released, [mediaId]);
});

test("confirm de video es idempotente y no vuelve a leer el archivo", async () => {
  const { svc, mediaId, storage } = await uploadedVideo();
  await svc.confirm(confirmVideo(mediaId));
  storage.getRange = async () => {
    throw new Error("no debería leer otra vez");
  };
  const again = await svc.confirm(confirmVideo(mediaId));
  assert.equal(again.status, 200);
  assert.equal((again.body as { durationSec: number }).durationSec, 30);
});

const jpgFile = { contentType: "image/jpeg", bytes: 2 * MB, width: 1080, height: 1080 };
const pngFile = { contentType: "image/png", bytes: 2 * MB, width: 1080, height: 1080 };

test("precheck: un carrusel con un PNG en Instagram se rechaza antes de subir y señala cuál", async () => {
  const { svc, db } = setup();
  const r = await svc.precheck({ orgId: "o1", clientId: "c1", postKind: "POST" as const, accountIds: ["ig1"], files: [jpgFile, jpgFile, pngFile] });
  assert.equal(r.status, 422);
  const b = r.body as { fileIndex: number; message: string };
  assert.equal(b.fileIndex, 2);
  assert.match(b.message, /Imagen 3/);
  assert.equal(db.media.size, 0);
});

test("precheck: de 2 a 10 imágenes pasa; 11 o ninguna no; una sola imagen es una publicación normal", async () => {
  const { svc } = setup();
  const ok = (n: number) => svc.precheck({ orgId: "o1", clientId: "c1", postKind: "POST" as const, accountIds: ["ig1", "fb1"], files: Array(n).fill(jpgFile) });
  assert.equal((await ok(2)).status, 200);
  assert.equal((await ok(10)).status, 200);
  assert.equal((await ok(1)).status, 200);
  const many = await ok(11);
  assert.equal(many.status, 422);
  assert.equal((many.body as { code: string }).code, "count");
  assert.equal((await ok(0)).status, 422);
});

test("precheck: cuentas ajenas → 404, sin cuentas → 422", async () => {
  const { svc } = setup();
  assert.equal((await svc.precheck({ orgId: "o1", clientId: "c1", postKind: "POST" as const, accountIds: ["igX"], files: [jpgFile] })).status, 404);
  assert.equal((await svc.precheck({ orgId: "o1", clientId: "c1", postKind: "POST" as const, accountIds: [], files: [jpgFile] })).status, 422);
});

test("precheck: un Reel con dos archivos se rechaza", async () => {
  const { svc } = setup();
  const v = { contentType: "video/mp4", bytes: 10 * MB, width: 1080, height: 1920, durationSec: 20 };
  const r = await svc.precheck({ orgId: "o1", clientId: "c1", postKind: "REEL" as const, accountIds: ["ig1"], files: [v, v] });
  assert.equal(r.status, 422);
  assert.equal((r.body as { code: string }).code, "count");
});

test("confirm de video: la duración con decimales se valida tal cual pero se guarda como entero", async () => {
  const { svc, mediaId, db } = await uploadedVideo();
  const r = await svc.confirm(confirmVideo(mediaId, { durationSec: 30.4 }));
  assert.equal(r.status, 200);
  assert.equal(db.media.get(mediaId)!.durationSec, 30);
});

test("confirm de video: 2,6 s no llega al mínimo de 3 s aunque redondee a 3", async () => {
  const { svc, mediaId } = await uploadedVideo();
  const r = await svc.confirm(confirmVideo(mediaId, { durationSec: 2.6 }));
  assert.equal(r.status, 422);
  assert.equal((r.body as { code: string }).code, "duration");
});
