// Fase 0 multi-red: un destino de una red no encendida nunca llega a Meta (publicar, reintentar, borrar) y nunca se reintenta solo.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
// @ts-expect-error node --test carga el .ts directo
import { Publisher } from "./publisher.ts";
// @ts-expect-error node --test carga el .ts directo
import { withNetworkGuard } from "./provider-guard.ts";
// @ts-expect-error node --test carga el .ts directo
import { sealToken } from "./token-vault.ts";
// @ts-expect-error node --test carga el .ts directo
import { MemoryStorage } from "./storage/memory.ts";

process.env.TOKEN_ENC_KEY = "k".repeat(48);
process.env.AUTH_SECRET = "a".repeat(48);
const NOW = new Date("2026-12-03T12:00:00Z");

type T = { id: string; accountId: string; network: string; status: string; attempts: number; failKind: string | null; externalPostId: string | null; error: string | null };

function setup(network: string, o: { status?: string; targetStatus?: string; externalPostId?: string | null; kind?: string } = {}) {
  const storage = new MemoryStorage();
  storage.put("social/o1/c1/m1.jpg", Buffer.alloc(1), "image/jpeg");
  const t: T = { id: "t1", accountId: "x", network, status: o.targetStatus ?? "PENDING", attempts: 0, failKind: null, externalPostId: o.externalPostId ?? null, error: null };
  const st = { postStatus: o.status ?? "DRAFT", finished: [] as Record<string, unknown>[], notified: 0 };
  const inner: string[] = [];
  const db = {
    async getPost(_o: string, id: string) {
      if (id !== "p1") return null;
      return { id: "p1", clientId: "c1", captionBase: "x", status: st.postStatus, kind: o.kind ?? "POST", contentItemId: null,
        targets: [{ ...t, externalId: "e1", accountName: "Ajena", accountStatus: "CONNECTED", tokenEnc: sealToken("TOK-SECRETO"), outcomeUnknown: false, permalink: null, captionOverride: null, lastAttemptAt: null, nextCheckAt: null }],
        media: [{ id: "m1", url: "u", r2Key: "social/o1/c1/m1.jpg", deletedAt: null }] };
    },
    async claimTarget() { if (t.status !== "PENDING" && t.status !== "FAILED") return false; t.status = "CLAIMED"; return true; },
    async finishTarget(_o: string, _id: string, _tk: string, r: { status: string; attempts: number; failKind?: string | null; error?: string | null }) { st.finished.push(r); Object.assign(t, { status: r.status, attempts: r.attempts, failKind: r.failKind ?? null, error: r.error ?? null }); },
    async setPostStatus(_o: string, _id: string, s: string) { st.postStatus = s; },
    async setAccountStatus() {}, async notifyReconnect() {}, async notifyPostFailed() { st.notified++; }, async markProcessing() {}, async claimCheck() { return false; }, async markContentUploaded() {},
    async staleClaimed() { return []; }, async deletePost() {}, async deleteDraftPost() {}, async reopenScheduled() { return true; }, async markMediaGone() {},
  };
  const spy = {
    async publishStep(x: { network: string }) { inner.push(`publishStep:${x.network}`); return { ok: true as const, externalPostId: "p", permalink: "l" }; },
    async start(x: { network: string }) { inner.push(`start:${x.network}`); return { state: "DONE" as const, externalPostId: "p", permalink: "l" }; },
    async check(x: { network: string }) { inner.push(`check:${x.network}`); return { state: "READY" as const }; },
    async finish(x: { network: string }) { inner.push(`finish:${x.network}`); return { ok: true as const, externalPostId: "p", permalink: "l" }; },
    async remove(x: { network: string }) { inner.push(`remove:${x.network}`); return { ok: true as const, gone: false }; },
  };
  const quota = { async release() {} };
  const pub = new Publisher({ db: db as never, provider: withNetworkGuard(spy as never), storage, quota, audit: (async () => {}) as never, now: () => NOW, onError: () => {} });
  return { pub, st, t, inner };
}

test("reintentar un destino de red no encendida: no hay llamada a Meta, queda FAILED permanente con mensaje claro y sin token", async () => {
  for (const network of ["TIKTOK", "YOUTUBE", ""]) {
    const { pub, st, t, inner } = setup(network);
    await pub.retryTarget("o1", "p1", "t1", {});
    assert.deepEqual(inner, [], network);
    assert.equal(t.status, "FAILED");
    assert.equal(t.failKind, "PERMANENT");
    assert.equal(t.attempts, 3, "se agotan los intentos: no vuelve a entrar al reintento automático");
    assert.match(t.error ?? "", /Red no disponible/);
    assert.equal(JSON.stringify(st.finished).includes("TOK-SECRETO"), false);
    assert.equal(st.postStatus, "FAILED");
  }
});

test("un video en una red no encendida tampoco llama a Meta (camino de start/check/finish)", async () => {
  const { pub, t, inner } = setup("TIKTOK", { kind: "REEL" });
  await pub.retryTarget("o1", "p1", "t1", {});
  assert.deepEqual(inner, []);
  assert.equal(t.status, "FAILED");
});

test("un destino FAILED permanente de red ajena no es reintentable automáticamente", async () => {
  const { pub, t } = setup("YOUTUBE");
  await pub.retryTarget("o1", "p1", "t1", {});
  const r = await pub.runDueTarget("o1", "p1", "t1");
  assert.equal(r.status, 409);
  assert.equal(t.attempts, 3);
});

test("borrar una publicación ya publicada en una red no encendida: sin llamada a Meta y 409 por ese destino (no se borra nada del CRM)", async () => {
  const { pub, inner } = setup("TIKTOK", { status: "PUBLISHED", targetStatus: "PUBLISHED", externalPostId: "ext1" });
  const r = await pub.deletePost("o1", "p1", { network: true });
  assert.deepEqual(inner, []);
  assert.equal(r.status, 409);
  const body = r.body as { failures: { network: string; message: string; reconnect: boolean }[] };
  assert.equal(body.failures.length, 1);
  assert.equal(body.failures[0].network, "TIKTOK");
  assert.match(body.failures[0].message, /Red no disponible/);
  assert.equal(body.failures[0].reconnect, false);
});

test("control: una cuenta de Instagram sí llega al proveedor (Meta no cambia)", async () => {
  const { pub, inner, t } = setup("INSTAGRAM");
  await pub.retryTarget("o1", "p1", "t1", {});
  assert.deepEqual(inner, ["publishStep:INSTAGRAM"]);
  assert.equal(t.status, "PUBLISHED");
});

test("server.ts monta la guarda de red en el único punto donde se construye el proveedor de publicación", () => {
  const src = readFileSync(new URL("./server.ts", import.meta.url), "utf8");
  assert.match(src, /provider:\s*withNetworkGuard\(new MetaProvider\(/);
  assert.equal((src.match(/new MetaProvider\(/g) ?? []).length, 1, "no debe haber otro proveedor de publicación sin guarda");
});
