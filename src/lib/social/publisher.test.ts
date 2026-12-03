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

const NOW = new Date("2026-12-03T12:00:00Z");
type T = { id: string; postId: string; accountId: string; status: string; attempts: number; lastAttemptAt: Date | null; outcomeUnknown: boolean; permalink: string | null; error: string | null; captionOverride: string | null; claimToken: string | null; claimedAt: Date | null };
type Reply = { ok: true; externalPostId: string; permalink: string } | { ok: false; reason: string; retriable: boolean; outcomeUnknown: boolean; reconnect: boolean };

function setup(script: Record<string, Reply[] | (() => Promise<Reply>)> = {}) {
  const storage = new MemoryStorage();
  storage.put("social/o1/c1/m1.jpg", Buffer.alloc(1), "image/jpeg");
  const st = {
    accounts: new Map<string, { id: string; orgId: string; clientId: string; network: string; externalId: string; name: string; status: string; tokenEnc: string | null }>([
      ["ig", { id: "ig", orgId: "o1", clientId: "c1", network: "INSTAGRAM", externalId: "ig1", name: "@uno", status: "CONNECTED", tokenEnc: sealToken("TOK-IG") }],
      ["fb", { id: "fb", orgId: "o1", clientId: "c1", network: "FACEBOOK", externalId: "pg1", name: "Uno", status: "CONNECTED", tokenEnc: sealToken("TOK-FB") }],
      ["other", { id: "other", orgId: "o1", clientId: "c2", network: "FACEBOOK", externalId: "pg2", name: "Dos", status: "CONNECTED", tokenEnc: sealToken("T") }],
    ]),
    post: null as null | { id: string; orgId: string; clientId: string; caption: string; status: string },
    targets: [] as T[],
    media: [{ id: "m1", orgId: "o1", clientId: "c1", r2Key: "social/o1/c1/m1.jpg", url: "https://media.noxthy.co/social/o1/c1/m1.jpg", deletedAt: null as Date | null, confirmed: true, postId: null as string | null }],
  };
  const audits: { event: string; targetId?: string; detail: Record<string, unknown> }[] = [];
  const notes: string[] = [];
  const released: string[] = [];
  const calls: { accountId: string; token: string; caption: string }[] = [];
  const db = {
    async createPost(i: { orgId: string; clientId: string; userId: string; caption: string; accounts: { accountId: string; caption?: string }[]; mediaId: string }) {
      const ok = i.accounts.every((a) => { const x = st.accounts.get(a.accountId); return x && x.orgId === i.orgId && x.clientId === i.clientId; });
      const m = st.media.find((x) => x.id === i.mediaId && x.orgId === i.orgId && x.clientId === i.clientId && x.confirmed && !x.deletedAt && !x.postId);
      if (!ok || !m || i.accounts.length === 0) return { ok: false as const };
      st.post = { id: "p1", orgId: i.orgId, clientId: i.clientId, caption: i.caption, status: "DRAFT" };
      m.postId = "p1";
      st.targets = i.accounts.map((a, n) => ({ id: `t${n + 1}`, postId: "p1", accountId: a.accountId, status: "PENDING", attempts: 0, lastAttemptAt: null, outcomeUnknown: false, permalink: null, error: null, captionOverride: a.caption ?? null, claimToken: null, claimedAt: null }));
      return { ok: true as const, postId: "p1" };
    },
    async getPost(orgId: string, postId: string) {
      if (!st.post || st.post.id !== postId || st.post.orgId !== orgId) return null;
      return {
        id: st.post.id, clientId: st.post.clientId, captionBase: st.post.caption, status: st.post.status,
        targets: st.targets.map((t) => { const a = st.accounts.get(t.accountId)!; return { ...t, network: a.network, externalId: a.externalId, accountName: a.name, accountStatus: a.status, tokenEnc: a.tokenEnc }; }),
        media: st.media.filter((m) => m.postId === postId).map((m) => ({ id: m.id, url: m.url, r2Key: m.r2Key, deletedAt: m.deletedAt })),
      };
    },
    async claimTarget(_o: string, id: string, token: string, now: Date) {
      const t = st.targets.find((x) => x.id === id);
      if (!t || (t.status !== "PENDING" && t.status !== "FAILED")) return false;
      t.status = "CLAIMED"; t.claimToken = token; t.claimedAt = now; return true;
    },
    async finishTarget(_o: string, id: string, token: string, r: { status: string; externalPostId?: string; permalink?: string; error?: string | null; outcomeUnknown: boolean; attempts: number; at: Date }) {
      const t = st.targets.find((x) => x.id === id);
      if (!t || t.claimToken !== token) return;
      Object.assign(t, { status: r.status, permalink: r.permalink ?? t.permalink, error: r.error ?? null, outcomeUnknown: r.outcomeUnknown, attempts: r.attempts, lastAttemptAt: r.at, claimToken: null, claimedAt: null });
    },
    async setAccountStatus(_o: string, id: string, status: string) { st.accounts.get(id)!.status = status; },
    async setPostStatus(_o: string, _id: string, status: string) { st.post!.status = status; },
    async staleClaimed(_o: string, before: Date) { return st.targets.filter((t) => t.status === "CLAIMED" && t.claimedAt && t.claimedAt < before).map((t) => ({ id: t.id, postId: t.postId, accountId: t.accountId, claimToken: t.claimToken, attempts: t.attempts })); },
    async notifyReconnect(_o: string, name: string) { notes.push(name); },
    async markMediaGone(_o: string, id: string) { const m = st.media.find((x) => x.id === id)!; m.deletedAt = NOW; },
  };
  const provider = {
    async publishStep(t: { externalId: string; accessToken: string; caption: string; network: string }) {
      const id = t.network === "INSTAGRAM" ? "ig" : "fb";
      calls.push({ accountId: id, token: t.accessToken, caption: t.caption });
      const s = script[id];
      if (typeof s === "function") return s();
      const r = s?.shift();
      return r ?? { ok: true as const, externalPostId: `${id}-post`, permalink: `https://x/${id}` };
    },
  };
  const quota = { async release(_o: string, id: string) { released.push(id); } };
  const errors: string[] = [];
  let n = 0;
  const pub = new Publisher({ db, provider, storage, quota, audit: async (_o: string, event: string, d: { targetId?: string; detail: Record<string, unknown> }) => { audits.push({ event, ...d }); }, now: () => NOW, newToken: () => `tok${++n}`, onError: (w: string) => errors.push(w) });
  return { pub, st, storage, audits, notes, released, calls, errors, db };
}
const create = (p: Publisher, accounts: { accountId: string; caption?: string }[] = [{ accountId: "ig" }, { accountId: "fb" }]) => p.create({ orgId: "o1", clientId: "c1", userId: "u1", caption: "Hola", accounts, mediaId: "m1" });
type Tg = { id: string; accountId: string; status: string; permalink: string | null };
const tg = (r: { body: Record<string, unknown> }) => r.body.targets as Tg[];
const fail = (over: Partial<Extract<Reply, { ok: false }>> = {}): Reply => ({ ok: false, reason: "falló", retriable: true, outcomeUnknown: false, reconnect: false, ...over });

test("todo publicado: PUBLISHED con permalinks, borra el archivo y libera el espacio", async () => {
  const { pub, st, storage, released } = setup();
  const c = await create(pub);
  assert.equal(c.status, 200);
  const r = await pub.publish("o1", "p1");
  assert.equal(r.status, 200);
  assert.equal(r.body.status, "PUBLISHED");
  assert.deepEqual(tg(r).map((t) => t.permalink).sort(), ["https://x/fb", "https://x/ig"]);
  assert.equal(await storage.head("social/o1/c1/m1.jpg"), null);
  assert.deepEqual(released, ["m1"]);
  assert.equal(st.post!.status, "PUBLISHED");
});

test("IG ok y FB falla (reintentable): PARTIAL, IG conserva su enlace y el archivo NO se borra", async () => {
  const { pub, storage, released } = setup({ fb: [fail()] });
  await create(pub);
  const r = await pub.publish("o1", "p1");
  assert.equal(r.body.status, "PARTIAL");
  const ig = tg(r).find((t) => t.accountId === "ig")!;
  assert.equal(ig.status, "PUBLISHED");
  assert.equal(ig.permalink, "https://x/ig");
  assert.ok(await storage.head("social/o1/c1/m1.jpg"));
  assert.deepEqual(released, []);
});

test("reintento solo de FB: queda PUBLISHED, no vuelve a llamar a IG y borra el archivo", async () => {
  const { pub, storage, calls } = setup({ fb: [fail()] });
  await create(pub);
  await pub.publish("o1", "p1");
  const before = calls.filter((c) => c.accountId === "ig").length;
  const r = await pub.retryTarget("o1", "p1", "t2", {});
  assert.equal(r.status, 200);
  assert.equal(r.body.status, "PUBLISHED");
  assert.equal(calls.filter((c) => c.accountId === "ig").length, before);
  assert.equal(await storage.head("social/o1/c1/m1.jpg"), null);
});

test("doble clic: cada cuenta recibe una sola publicación", async () => {
  const { pub, calls } = setup();
  await create(pub);
  await Promise.all([pub.publish("o1", "p1"), pub.publish("o1", "p1")]);
  assert.equal(calls.filter((c) => c.accountId === "ig").length, 1);
  assert.equal(calls.filter((c) => c.accountId === "fb").length, 1);
});

test("cuenta revocada: no publica, queda RECONNECT_NEEDED, intento no consumido y avisa", async () => {
  const { pub, st, calls, notes } = setup();
  st.accounts.get("fb")!.status = "RECONNECT_NEEDED";
  await create(pub);
  const r = await pub.publish("o1", "p1");
  assert.ok(!calls.some((c) => c.accountId === "fb"));
  assert.equal(st.targets.find((t) => t.accountId === "fb")!.attempts, 0);
  assert.equal(r.body.status, "PARTIAL");
  assert.ok(notes.length >= 1);
});

test("si Meta responde 190 (reconnect): la cuenta pasa a RECONNECT_NEEDED, se avisa y no se consume intento", async () => {
  const { pub, st, notes } = setup({ ig: [fail({ reconnect: true, retriable: false })] });
  await create(pub);
  await pub.publish("o1", "p1");
  assert.equal(st.accounts.get("ig")!.status, "RECONNECT_NEEDED");
  assert.equal(st.targets.find((t) => t.accountId === "ig")!.attempts, 0);
  assert.deepEqual(notes, ["@uno"]);
});

test("resultado incierto: exige confirm, escribe OUTCOME_UNKNOWN en auditoría y con confirm vuelve a intentar", async () => {
  const { pub, audits, calls } = setup({ ig: [fail({ outcomeUnknown: true })] });
  await create(pub);
  await pub.publish("o1", "p1");
  assert.equal(audits.filter((a) => a.event === "OUTCOME_UNKNOWN").length, 1);
  const refused = await pub.retryTarget("o1", "p1", "t1", {});
  assert.equal(refused.status, 409);
  assert.equal(refused.body.code, "confirm_needed");
  const n = calls.filter((c) => c.accountId === "ig").length;
  const ok = await pub.retryTarget("o1", "p1", "t1", { confirm: true });
  assert.equal(ok.status, 200);
  assert.equal(calls.filter((c) => c.accountId === "ig").length, n + 1);
});

test("fallo no reintentable agota la cuenta; con todas cerradas el archivo se borra y queda FAILED", async () => {
  const { pub, storage } = setup({ ig: [fail({ retriable: false })], fb: [fail({ retriable: false })] });
  await create(pub);
  const r = await pub.publish("o1", "p1");
  assert.equal(r.body.status, "FAILED");
  assert.equal(await storage.head("social/o1/c1/m1.jpg"), null);
  const again = await pub.retryTarget("o1", "p1", "t1", {});
  assert.equal(again.status, 409);
});

test("3 intentos fallidos cierran el reintento", async () => {
  const { pub } = setup({ fb: [fail(), fail(), fail()] });
  await create(pub, [{ accountId: "fb" }]);
  await pub.publish("o1", "p1");
  await pub.retryTarget("o1", "p1", "t1", {});
  await pub.retryTarget("o1", "p1", "t1", {});
  const r = await pub.retryTarget("o1", "p1", "t1", {});
  assert.equal(r.status, 409);
});

test("reintentar cuando el archivo ya se borró pide volver a subirlo", async () => {
  const { pub, st } = setup({ fb: [fail()] });
  await create(pub);
  await pub.publish("o1", "p1");
  st.media[0].deletedAt = NOW;
  const r = await pub.retryTarget("o1", "p1", "t2", {});
  assert.equal(r.status, 409);
  assert.equal(r.body.code, "media_gone");
});

test("aislamiento: cuenta de otro cliente, medio ajeno o de otra organización → 404 y nada se crea", async () => {
  const a = setup();
  assert.equal((await create(a.pub, [{ accountId: "other" }])).status, 404);
  assert.equal(a.st.post, null);
  const b = setup();
  assert.equal((await b.pub.create({ orgId: "o1", clientId: "c1", userId: "u", caption: "x", accounts: [{ accountId: "ig" }], mediaId: "zzz" })).status, 404);
  const c = setup();
  assert.equal((await c.pub.create({ orgId: "o2", clientId: "c1", userId: "u", caption: "x", accounts: [{ accountId: "ig" }], mediaId: "m1" })).status, 404);
  assert.equal((await c.pub.publish("o2", "p1")).status, 404);
});

test("el texto por cuenta tiene prioridad sobre el base y el token se descifra solo para la llamada", async () => {
  const { pub, calls } = setup();
  await create(pub, [{ accountId: "ig", caption: "Solo IG" }, { accountId: "fb" }]);
  await pub.publish("o1", "p1");
  assert.equal(calls.find((c) => c.accountId === "ig")!.caption, "Solo IG");
  assert.equal(calls.find((c) => c.accountId === "fb")!.caption, "Hola");
  assert.equal(calls.find((c) => c.accountId === "ig")!.token, "TOK-IG");
});

test("el motivo guardado no incluye tokens aunque el proveedor lo incluyera", async () => {
  const { pub, st } = setup({ fb: [fail({ reason: "error access_token=TOK-FB Bearer ABC" })] });
  await create(pub, [{ accountId: "fb" }]);
  await pub.publish("o1", "p1");
  assert.ok(!JSON.stringify(st.targets).includes("TOK-FB"));
  assert.ok(!JSON.stringify(st.targets).includes("ABC"));
});

test("si el proveedor lanza una excepción, ese destino falla y los demás siguen", async () => {
  const { pub } = setup({ ig: async () => { throw new Error("boom"); } });
  await create(pub);
  const r = await pub.publish("o1", "p1");
  assert.equal(r.body.status, "PARTIAL");
  assert.equal(tg(r).find((t) => t.accountId === "fb")!.status, "PUBLISHED");
});

test("Reaper: un destino CLAIMED por más de 5 minutos pasa a FAILED con resultado incierto y se audita", async () => {
  const { pub, st, audits } = setup();
  await create(pub);
  st.targets[0].status = "CLAIMED";
  st.targets[0].claimToken = "viejo";
  st.targets[0].claimedAt = new Date(NOW.getTime() - 6 * 60 * 1000);
  st.targets[1].status = "CLAIMED";
  st.targets[1].claimedAt = new Date(NOW.getTime() - 60 * 1000);
  assert.equal(await pub.reapStale("o1"), 1);
  assert.equal(st.targets[0].status, "FAILED");
  assert.equal(st.targets[0].outcomeUnknown, true);
  assert.equal(st.targets[1].status, "CLAIMED", "el reciente no se toca");
  assert.equal(audits.filter((a) => a.event === "OUTCOME_UNKNOWN").length, 1);
});

test("publicar un post que ya terminó no vuelve a llamar a las redes", async () => {
  const { pub, calls } = setup();
  await create(pub);
  await pub.publish("o1", "p1");
  const n = calls.length;
  await pub.publish("o1", "p1");
  assert.equal(calls.length, n);
});
