import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { Publisher } from "./publisher.ts";
// @ts-expect-error node --test carga el .ts directo
import { sealToken } from "./token-vault.ts";
// @ts-expect-error node --test carga el .ts directo
import { MemoryStorage } from "./storage/memory.ts";

process.env.TOKEN_ENC_KEY = "k".repeat(48);
process.env.AUTH_SECRET = "a".repeat(48);

type Rm = { ok: true; gone: boolean } | { ok: false; reason: string; retriable: boolean; reconnect: boolean };
type T = { id: string; accountId: string; network: string; status: string; externalPostId: string | null; accountStatus?: string; tokenEnc?: string | null };

function setup(o: { status?: string; targets?: T[]; rm?: (network: string, id: string, token: string) => Rm; storageFails?: boolean } = {}) {
  const storage = new MemoryStorage();
  storage.put("social/o1/c1/a.jpg", Buffer.alloc(1), "image/jpeg");
  const st = { exists: true, status: o.status ?? "PUBLISHED", media: [{ id: "m1", r2Key: "social/o1/c1/a.jpg", url: "u", deletedAt: null as Date | null }] };
  const targets: T[] = o.targets ?? [
    { id: "t1", accountId: "ig", network: "INSTAGRAM", status: "PUBLISHED", externalPostId: "igm1" },
    { id: "t2", accountId: "fb", network: "FACEBOOK", status: "PUBLISHED", externalPostId: "pg1_9" },
  ];
  const log = { removed: [] as string[], tokens: [] as string[], deleted: 0, released: [] as string[], audits: [] as { event: string; detail: Record<string, unknown> }[], cancelled: 0 };
  const db = {
    async getPost(_o: string, id: string) {
      if (!st.exists || id !== "p1") return null;
      return {
        id: "p1", clientId: "c1", captionBase: "x", status: st.status, kind: "POST", contentItemId: null,
        targets: targets.map((t) => ({ id: t.id, accountId: t.accountId, network: t.network, externalId: "x", accountName: t.network === "INSTAGRAM" ? "@uno" : "Uno", accountStatus: t.accountStatus ?? "CONNECTED", tokenEnc: t.tokenEnc === undefined ? sealToken(`TOK-${t.network}`) : t.tokenEnc, status: t.status, attempts: 1, lastAttemptAt: null, outcomeUnknown: false, permalink: null, error: null, captionOverride: null, externalPostId: t.externalPostId })),
        media: st.media.map((m) => ({ ...m })),
      };
    },
    async deletePost() { st.exists = false; log.deleted++; },
    async reopenScheduled() { return true; },
    async deleteDraftPost() { st.exists = false; log.cancelled++; },
  };
  const provider = {
    async remove(t: { network: string; accessToken: string }, id: string): Promise<Rm> {
      log.removed.push(`${t.network}:${id}`);
      log.tokens.push(t.accessToken);
      return o.rm ? o.rm(t.network, id, t.accessToken) : { ok: true, gone: false };
    },
  };
  storage.failDelete = !!o.storageFails;
  const quota = { async release(_o: string, id: string) { log.released.push(id); } };
  const audit = async (_o: string, event: string, data: { detail: Record<string, unknown> }) => { log.audits.push({ event, detail: data.detail }); };
  const pub = new Publisher({ db: db as never, provider: provider as never, storage, quota, audit: audit as never, onError: () => {} });
  return { pub, log, st, storage };
}

test("borrar en todo: Facebook, Instagram, el archivo de R2 y el registro", async () => {
  const { pub, log, st, storage } = setup();
  const r = await pub.deletePost("o1", "p1", { network: true, by: "u1" });
  assert.equal(r.status, 200);
  assert.deepEqual(log.removed.sort(), ["FACEBOOK:pg1_9", "INSTAGRAM:igm1"]);
  assert.deepEqual(log.tokens.sort(), ["TOK-FACEBOOK", "TOK-INSTAGRAM"], "cada red usa su propio token descifrado");
  assert.equal(st.exists, false);
  assert.equal(log.deleted, 1);
  assert.deepEqual(log.released, ["m1"]);
  assert.equal((await storage.list("social/o1/c1/")).length, 0, "el archivo ya no está en R2");
  assert.equal(log.audits[0].event, "POST_DELETED");
  assert.equal(JSON.stringify(log.audits[0].detail).includes("TOK"), false);
});

test("solo del CRM: no llama a las redes pero sí borra archivo y registro", async () => {
  const { pub, log, st } = setup();
  const r = await pub.deletePost("o1", "p1", { network: false });
  assert.equal(r.status, 200);
  assert.equal(log.removed.length, 0);
  assert.equal(st.exists, false);
  assert.deepEqual(log.released, ["m1"]);
});

test("si una red falla no se borra nada local y se dice cuál; reintentar es seguro", async () => {
  let igOk = false;
  const { pub, log, st } = setup({ rm: (n) => (n === "INSTAGRAM" && !igOk ? { ok: false, reason: "Instagram no permitió borrarlo", retriable: false, reconnect: true } : { ok: true, gone: false }) });
  const r = await pub.deletePost("o1", "p1", { network: true });
  assert.equal(r.status, 409);
  assert.equal(r.body.code, "network");
  const failures = r.body.failures as { network: string; account: string; message: string; reconnect: boolean }[];
  assert.equal(failures.length, 1);
  assert.equal(failures[0].network, "INSTAGRAM");
  assert.equal(failures[0].account, "@uno");
  assert.equal(failures[0].reconnect, true);
  assert.equal(st.exists, true, "el registro se conserva para poder reintentar");
  assert.equal(log.deleted, 0);
  assert.equal(log.released.length, 0);
  igOk = true;
  assert.equal((await pub.deletePost("o1", "p1", { network: true })).status, 200);
  assert.equal(st.exists, false);
});

test("cuenta sin acceso vigente: falla esa cuenta pidiendo reconectar, sin llamar a la red", async () => {
  const { pub, log } = setup({ targets: [{ id: "t1", accountId: "ig", network: "INSTAGRAM", status: "PUBLISHED", externalPostId: "igm1", accountStatus: "RECONNECT_NEEDED", tokenEnc: null }] });
  const r = await pub.deletePost("o1", "p1", { network: true });
  assert.equal(r.status, 409);
  assert.equal(log.removed.length, 0);
  assert.equal((r.body.failures as { reconnect: boolean }[])[0].reconnect, true);
});

test("solo se piden a la red las cuentas que sí publicaron", async () => {
  const { pub, log } = setup({ targets: [
    { id: "t1", accountId: "ig", network: "INSTAGRAM", status: "FAILED", externalPostId: null },
    { id: "t2", accountId: "fb", network: "FACEBOOK", status: "PUBLISHED", externalPostId: "pg1_9" },
    { id: "t3", accountId: "fb2", network: "FACEBOOK", status: "PUBLISHED", externalPostId: null },
  ] });
  assert.equal((await pub.deletePost("o1", "p1", { network: true })).status, 200);
  assert.deepEqual(log.removed, ["FACEBOOK:pg1_9"]);
});

test("mientras se publica o la red procesa el video no se puede borrar", async () => {
  for (const status of ["PUBLISHING", "PROCESSING"]) {
    const { pub, log } = setup({ status });
    const r = await pub.deletePost("o1", "p1", { network: true });
    assert.equal(r.status, 409);
    assert.equal(r.body.code, "busy");
    assert.equal(log.removed.length, 0);
    assert.equal(log.deleted, 0);
  }
  const { pub } = setup({ targets: [{ id: "t1", accountId: "ig", network: "INSTAGRAM", status: "CLAIMED", externalPostId: null }] });
  assert.equal((await pub.deletePost("o1", "p1", { network: true })).body.code, "busy");
});

test("programada o en borrador: se cancela como siempre, sin tocar redes", async () => {
  for (const status of ["SCHEDULED", "DRAFT"]) {
    const { pub, log, st } = setup({ status, targets: [{ id: "t1", accountId: "ig", network: "INSTAGRAM", status: "PENDING", externalPostId: null }] });
    assert.equal((await pub.deletePost("o1", "p1", { network: true })).status, 200);
    assert.equal(log.removed.length, 0);
    assert.equal(log.cancelled, 1);
    assert.equal(st.exists, false);
  }
});

test("si R2 falla, el registro se conserva (nada queda ocupando espacio sin dueño) y se puede reintentar", async () => {
  const { pub, st, log } = setup({ storageFails: true });
  const r = await pub.deletePost("o1", "p1", { network: false });
  assert.equal(r.status, 502);
  assert.equal(r.body.code, "storage");
  assert.equal(st.exists, true);
  assert.equal(log.deleted, 0);
});

test("una publicación que no existe o es de otra organización da 404", async () => {
  const { pub } = setup();
  assert.equal((await pub.deletePost("o1", "otro", { network: true })).status, 404);
});

test("archivos ya borrados (publicación terminada) no se vuelven a tocar", async () => {
  const { pub, st, log } = setup();
  st.media[0].deletedAt = new Date();
  assert.equal((await pub.deletePost("o1", "p1", { network: false })).status, 200);
  assert.equal(log.released.length, 0);
});

test("un destino que no quedó publicado no se pide a la red aunque tenga id", async () => {
  const { pub, log } = setup({ targets: [{ id: "t1", accountId: "fb", network: "FACEBOOK", status: "FAILED", externalPostId: "pg1_9" }] });
  assert.equal((await pub.deletePost("o1", "p1", { network: true })).status, 200);
  assert.equal(log.removed.length, 0);
});
