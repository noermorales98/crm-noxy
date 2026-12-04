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

const MIN = 60_000;
const T0 = new Date("2026-12-04T12:00:00Z");
type Tgt = { id: string; postId: string; accountId: string; status: string; attempts: number; lastAttemptAt: Date | null; outcomeUnknown: boolean; permalink: string | null; error: string | null; captionOverride: string | null; claimToken: string | null; claimedAt: Date | null; containerId: string | null; nextCheckAt: Date | null; failKind: string | null };
type Fail = { reason: string; retriable: boolean; outcomeUnknown: boolean; reconnect: boolean };
type Start = { state: "DONE"; externalPostId: string; permalink: string } | { state: "PROCESSING"; containerId: string } | ({ state: "FAILED" } & Fail);
type Check = { state: "IN_PROGRESS" } | { state: "READY" } | ({ state: "FAILED" } & Fail);
type Fin = { ok: true; externalPostId: string; permalink: string } | ({ ok: false } & Fail);
const F = (o: Partial<Fail> = {}): Fail => ({ reason: "falló", retriable: false, outcomeUnknown: false, reconnect: false, ...o });
const KEY = "social/o1/c1/v1.mp4";

function setup(o: { kind?: string; media?: { id: string; kind: string; key: string }[]; accounts?: string[]; contentItemId?: string | null; uploadFails?: boolean } = {}) {
  const clock = { now: new Date(T0) };
  const storage = new MemoryStorage();
  const media = o.media ?? [{ id: "m1", kind: "VIDEO", key: KEY }];
  for (const m of media) storage.put(m.key, Buffer.alloc(1), "video/mp4");
  const acc: Record<string, { network: string; externalId: string; name: string; status: string; tokenEnc: string | null }> = {
    ig: { network: "INSTAGRAM", externalId: "ig1", name: "@uno", status: "CONNECTED", tokenEnc: sealToken("TOK-IG") },
    fb: { network: "FACEBOOK", externalId: "pg1", name: "Uno", status: "CONNECTED", tokenEnc: sealToken("TOK-FB") },
  };
  const ids = o.accounts ?? ["ig", "fb"];
  const st = {
    post: { id: "p1", orgId: "o1", clientId: "c1", caption: "Hola", status: "DRAFT", kind: o.kind ?? "REEL", contentItemId: o.contentItemId ?? null },
    targets: ids.map((a, n): Tgt => ({ id: `t${n + 1}`, postId: "p1", accountId: a, status: "PENDING", attempts: 0, lastAttemptAt: null, outcomeUnknown: false, permalink: null, error: null, captionOverride: null, claimToken: null, claimedAt: null, containerId: null, nextCheckAt: null, failKind: null })),
    media: media.map((m, i) => ({ id: m.id, kind: m.kind, sortOrder: i, r2Key: m.key, url: `https://media.noxthy.co/${m.key}`, deletedAt: null as Date | null })),
  };
  const log = { uploaded: [] as { itemId: string; at: Date }[], start: [] as { acct: string; format: string; urls: string[] }[], check: 0, finish: 0, step: 0, failed: [] as string[], reconnect: [] as string[], released: [] as string[], audits: [] as string[], errors: [] as string[] };
  const q = { start: {} as Record<string, Start[]>, check: {} as Record<string, Check[]>, finish: {} as Record<string, Fin[]> };
  const acct = (net: string) => (net === "INSTAGRAM" ? "ig" : "fb");
  const db = {
    async createPost() { return { ok: false as const }; },
    async mediaInfo() { return null; },
    async accountNetworks() { return null; },
    async reopenScheduled() { return false; },
    async deleteDraftPost() {},
    async deletePost() {},
    async getPost(_o: string, id: string) {
      if (id !== st.post.id) return null;
      return {
        id: st.post.id, clientId: st.post.clientId, captionBase: st.post.caption, status: st.post.status, kind: st.post.kind, contentItemId: st.post.contentItemId,
        targets: st.targets.map((t) => { const a = acc[t.accountId]; return { ...t, network: a.network, externalId: a.externalId, accountName: a.name, accountStatus: a.status, tokenEnc: a.tokenEnc }; }),
        media: st.media.map((m) => ({ ...m })),
      };
    },
    async claimTarget(_o: string, id: string, token: string, now: Date, allowUnknown: boolean) {
      const t = st.targets.find((x) => x.id === id);
      if (!t || (t.status !== "PENDING" && t.status !== "FAILED") || t.attempts >= 3 || (t.outcomeUnknown && !allowUnknown)) return false;
      t.status = "CLAIMED"; t.claimToken = token; t.claimedAt = now; return true;
    },
    async finishTarget(_o: string, id: string, token: string, r: { status: string; permalink?: string; error?: string | null; outcomeUnknown: boolean; attempts: number; at: Date; failKind?: string | null; nextCheckAt?: Date | null }) {
      const t = st.targets.find((x) => x.id === id);
      if (!t || t.claimToken !== token) return;
      Object.assign(t, { status: r.status, permalink: r.permalink ?? t.permalink, error: r.error ?? null, outcomeUnknown: r.outcomeUnknown, attempts: r.attempts, lastAttemptAt: r.at, claimToken: null, claimedAt: null, failKind: r.failKind ?? null, nextCheckAt: r.nextCheckAt ?? null });
    },
    async markProcessing(_o: string, id: string, token: string, r: { containerId: string; nextCheckAt: Date; attempts: number; startedAt?: Date }) {
      const t = st.targets.find((x) => x.id === id);
      if (!t || t.claimToken !== token) return;
      Object.assign(t, { status: "PROCESSING", containerId: r.containerId, nextCheckAt: r.nextCheckAt, attempts: r.attempts, claimToken: null, claimedAt: null, ...(r.startedAt ? { lastAttemptAt: r.startedAt } : {}) });
    },
    async claimCheck(_o: string, id: string, token: string, now: Date) {
      const t = st.targets.find((x) => x.id === id);
      if (!t || t.status !== "PROCESSING" || t.claimToken !== null || (t.nextCheckAt && t.nextCheckAt > now)) return false;
      t.status = "CLAIMED"; t.claimToken = token; t.claimedAt = now; return true;
    },
    async setAccountStatus(_o: string, id: string, status: string) { acc[id].status = status; },
    async setPostStatus(_o: string, _id: string, status: string) { st.post.status = status; },
    async staleClaimed() { return []; },
    async notifyReconnect(_o: string, a: { id: string; name: string }) { log.reconnect.push(a.name); },
    async notifyPostFailed(_o: string, i: { postId: string; accountName: string }) { log.failed.push(i.accountName); },
    async markContentUploaded(_o: string, itemId: string, at: Date) { if (o.uploadFails) throw new Error("bd"); log.uploaded.push({ itemId, at }); },
  };
  const provider = {
    async publishStep() { log.step++; return { ok: true as const, externalPostId: "img", permalink: "https://x/img" }; },
    async start(t: { network: string }, spec: { format: string; media: { url: string }[] }): Promise<Start> {
      const a = acct(t.network);
      log.start.push({ acct: a, format: spec.format, urls: spec.media.map((m) => m.url) });
      return q.start[a]?.shift() ?? { state: "PROCESSING", containerId: `c-${a}` };
    },
    async check(t: { network: string }): Promise<Check> { log.check++; return q.check[acct(t.network)]?.shift() ?? { state: "READY" }; },
    async remove(): Promise<never> { throw new Error("no se usa aquí"); },
    async finish(t: { network: string }): Promise<Fin> { log.finish++; return q.finish[acct(t.network)]?.shift() ?? { ok: true, externalPostId: `post-${acct(t.network)}`, permalink: `https://x/${acct(t.network)}` }; },
  };
  const quota = { async release(_o: string, id: string) { log.released.push(id); } };
  let n = 0;
  const pub = new Publisher({ db, provider, storage, quota, audit: async (_o: string, e: string) => { log.audits.push(e); }, now: () => clock.now, newToken: () => `tok${++n}`, onError: (w: string) => log.errors.push(w) });
  const tick = (ms: number) => { clock.now = new Date(clock.now.getTime() + ms); };
  return { pub, st, storage, log, q, clock, tick, acc };
}
type Ctx = ReturnType<typeof setup>;
const tgt = (c: Ctx, id: string) => c.st.targets.find((t) => t.id === id)!;
const has = async (c: Ctx, key = KEY) => (await c.storage.head(key)) !== null;
const ready = async (c: Ctx, id: string) => c.pub.continueTarget("o1", "p1", id);

test("un Reel se envía con el formato y la dirección correctos y queda PROCESSING; el archivo se conserva", async () => {
  const c = setup();
  const r = await c.pub.publish("o1", "p1");
  assert.deepEqual(c.log.start.map((s) => s.format), ["REEL", "REEL"]);
  assert.deepEqual(c.log.start[0].urls, [`https://media.noxthy.co/${KEY}`]);
  assert.equal(c.log.check, 0, "no consulta dentro de la misma petición");
  assert.equal(tgt(c, "t1").status, "PROCESSING");
  assert.equal(tgt(c, "t1").containerId, "c-ig");
  assert.equal(tgt(c, "t1").attempts, 1);
  assert.equal(c.st.post.status, "PROCESSING");
  assert.equal(r.body.status, "PROCESSING");
  assert.equal(await has(c), true, "la red aún lo necesita");
  assert.deepEqual(c.log.released, []);
});

test("el formato sale del tipo y de la cantidad de archivos: carrusel con 2 o más imágenes, imagen sola con publishStep", async () => {
  const car = setup({ kind: "POST", media: [{ id: "m1", kind: "IMAGE", key: "social/o1/c1/a.jpg" }, { id: "m2", kind: "IMAGE", key: "social/o1/c1/b.jpg" }] });
  await car.pub.publish("o1", "p1");
  assert.equal(car.log.start[0].format, "CAROUSEL");
  assert.equal(car.log.start[0].urls.length, 2);
  const one = setup({ kind: "POST", media: [{ id: "m1", kind: "IMAGE", key: "social/o1/c1/a.jpg" }] });
  await one.pub.publish("o1", "p1");
  assert.equal(one.log.step, 2, "la imagen sola sigue por el camino de la fase 1");
  assert.equal(one.log.start.length, 0);
  assert.equal(one.st.post.status, "PUBLISHED");
});

test("continueTarget: si la red aún procesa, sigue PROCESSING y se vuelve a mirar en 5 minutos", async () => {
  const c = setup({ accounts: ["ig"] });
  await c.pub.publish("o1", "p1");
  c.q.check.ig = [{ state: "IN_PROGRESS" }];
  const r = await ready(c, "t1");
  assert.equal(r.status, 200);
  assert.equal(tgt(c, "t1").status, "PROCESSING");
  assert.equal(tgt(c, "t1").nextCheckAt?.getTime(), T0.getTime() + 5 * MIN);
  assert.equal(await has(c), true);
  c.tick(2 * MIN);
  assert.equal((await ready(c, "t1")).body.waiting, true, "aún no toca consultar");
  assert.equal(c.log.check, 1);
});

test("continueTarget: al terminar publica, anota el enlace y, como era el único destino, borra el video y libera el espacio (AC4)", async () => {
  const c = setup({ accounts: ["ig"] });
  await c.pub.publish("o1", "p1");
  assert.equal(await has(c), true);
  const r = await ready(c, "t1");
  assert.equal(tgt(c, "t1").status, "PUBLISHED");
  assert.equal(tgt(c, "t1").permalink, "https://x/ig");
  assert.equal(c.st.post.status, "PUBLISHED");
  assert.equal(r.body.status, "PUBLISHED");
  assert.equal(await has(c), false);
  assert.deepEqual(c.log.released, ["m1"]);
});

test("un destino publicado y otro con fallo definitivo: el video se borra al terminar el último (AC5)", async () => {
  const c = setup();
  await c.pub.publish("o1", "p1");
  c.q.check.fb = [{ state: "FAILED", ...F() }];
  await ready(c, "t1");
  assert.equal(await has(c), true, "el otro destino sigue procesando");
  await ready(c, "t2");
  assert.equal(tgt(c, "t2").status, "FAILED");
  assert.equal(tgt(c, "t2").failKind, "PERMANENT");
  assert.equal(c.st.post.status, "PARTIAL");
  assert.equal(await has(c), false);
  assert.deepEqual(c.log.failed, ["Uno"], "se avisa del fallo definitivo");
});

test("un destino que aún puede reintentar CONSERVA el video aunque el otro ya publicó (AC6)", async () => {
  const c = setup();
  c.q.start.fb = [{ state: "FAILED", ...F({ retriable: true }) }];
  await c.pub.publish("o1", "p1");
  await ready(c, "t1");
  assert.equal(tgt(c, "t1").status, "PUBLISHED");
  assert.equal(tgt(c, "t2").status, "FAILED");
  assert.equal(tgt(c, "t2").failKind, "TRANSIENT");
  assert.equal(tgt(c, "t2").nextCheckAt?.getTime(), T0.getTime() + 5 * MIN);
  assert.equal(await has(c), true);
  assert.equal(c.st.post.status, "PUBLISHING");
  assert.deepEqual(c.log.failed, [], "todavía no es definitivo: no se avisa");
});

test("reintento automático: 5 min, luego 30 min, y al 3.er fallo queda definitivo con UN aviso y el archivo se borra (AC8)", async () => {
  const c = setup({ accounts: ["ig"] });
  c.q.start.ig = [{ state: "FAILED", ...F({ retriable: true }) }, { state: "FAILED", ...F({ retriable: true }) }, { state: "FAILED", ...F({ retriable: true }) }];
  await c.pub.publish("o1", "p1");
  assert.equal(tgt(c, "t1").attempts, 1);
  assert.equal((await c.pub.runDueTarget("o1", "p1", "t1")).status, 409, "aún no toca");
  assert.equal(c.log.start.length, 1);
  c.tick(5 * MIN);
  await c.pub.runDueTarget("o1", "p1", "t1");
  assert.equal(tgt(c, "t1").attempts, 2);
  assert.equal(tgt(c, "t1").nextCheckAt?.getTime(), c.clock.now.getTime() + 30 * MIN);
  c.tick(30 * MIN);
  await c.pub.runDueTarget("o1", "p1", "t1");
  assert.equal(tgt(c, "t1").attempts, 3);
  assert.equal(tgt(c, "t1").nextCheckAt, null);
  assert.equal(c.st.post.status, "FAILED");
  assert.equal(await has(c), false);
  assert.deepEqual(c.log.failed, ["@uno"], "un solo aviso");
  assert.equal(c.log.start.length, 3);
  assert.equal((await c.pub.runDueTarget("o1", "p1", "t1")).status, 409, "ya no hay más intentos");
});

test("un resultado incierto NUNCA se reintenta solo (AC9)", async () => {
  const c = setup({ accounts: ["ig"] });
  c.q.start.ig = [{ state: "FAILED", ...F({ outcomeUnknown: true, retriable: true }) }];
  await c.pub.publish("o1", "p1");
  assert.equal(tgt(c, "t1").outcomeUnknown, true);
  assert.equal(tgt(c, "t1").failKind, "UNKNOWN");
  assert.equal(tgt(c, "t1").nextCheckAt, null);
  c.tick(24 * 60 * MIN);
  assert.equal((await c.pub.runDueTarget("o1", "p1", "t1")).status, 409);
  assert.equal(c.log.start.length, 1);
  assert.equal(await has(c), true, "se conserva por si la persona confirma el reintento");
});

test("dos llamadas simultáneas sobre el mismo destino: se consulta y se publica una sola vez (AC10)", async () => {
  const c = setup({ accounts: ["ig"] });
  await c.pub.publish("o1", "p1");
  const [a, b] = await Promise.all([ready(c, "t1"), ready(c, "t1")]);
  assert.equal(c.log.check, 1);
  assert.equal(c.log.finish, 1);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  assert.equal(tgt(c, "t1").status, "PUBLISHED");
});

test("si a los 30 minutos la red sigue procesando, falla con motivo, se avisa y el archivo se borra", async () => {
  const c = setup({ accounts: ["ig"] });
  await c.pub.publish("o1", "p1");
  c.q.check.ig = [{ state: "IN_PROGRESS" }];
  c.tick(30 * MIN);
  await ready(c, "t1");
  assert.equal(tgt(c, "t1").status, "FAILED");
  assert.equal(tgt(c, "t1").failKind, "PERMANENT");
  assert.match(tgt(c, "t1").error ?? "", /tard/i);
  assert.deepEqual(c.log.failed, ["@uno"]);
  assert.equal(await has(c), false);
});

test("un fallo al CONSULTAR no es un fallo del video: sigue procesando y no gasta intentos", async () => {
  const c = setup({ accounts: ["ig"] });
  await c.pub.publish("o1", "p1");
  c.q.check.ig = [{ state: "FAILED", ...F({ retriable: true }) }];
  await ready(c, "t1");
  assert.equal(tgt(c, "t1").status, "PROCESSING");
  assert.equal(tgt(c, "t1").attempts, 1);
  assert.equal(tgt(c, "t1").nextCheckAt?.getTime(), T0.getTime() + 5 * MIN);
  assert.equal(await has(c), true);
});

test("si al cerrar la publicación la red no confirma, es incierto, no se reintenta y el archivo se conserva", async () => {
  const c = setup({ accounts: ["ig"] });
  await c.pub.publish("o1", "p1");
  c.q.finish.ig = [{ ok: false, ...F({ outcomeUnknown: true }) }];
  await ready(c, "t1");
  assert.equal(tgt(c, "t1").failKind, "UNKNOWN");
  assert.equal(tgt(c, "t1").outcomeUnknown, true);
  assert.equal(await has(c), true);
  assert.ok(c.log.audits.includes("OUTCOME_UNKNOWN"));
});

test("acceso vencido a mitad del proceso: falla pidiendo reconectar y avisa; no se consulta a la red", async () => {
  const c = setup({ accounts: ["ig"] });
  await c.pub.publish("o1", "p1");
  c.acc.ig.status = "RECONNECT_NEEDED";
  await ready(c, "t1");
  assert.equal(c.log.check, 0);
  assert.equal(tgt(c, "t1").status, "FAILED");
  assert.equal(tgt(c, "t1").failKind, "RECONNECT");
  assert.deepEqual(c.log.reconnect, ["@uno"]);
  assert.equal(await has(c), true, "tras reconectar se puede reintentar");
});

test("una publicación que no está procesando no se puede continuar", async () => {
  const c = setup({ accounts: ["ig"] });
  assert.equal((await ready(c, "t1")).status, 409);
  assert.equal((await ready(c, "nope")).status, 404);
});

// ───────────── Vínculo con la pieza del calendario (T113) ─────────────
test("al completarse todas las cuentas, la pieza vinculada pasa a «subido» una sola vez", async () => {
  const c = setup({ contentItemId: "pieza1" });
  await c.pub.publish("o1", "p1");
  assert.equal(c.log.uploaded.length, 0, "aún procesando: la pieza no cambia");
  c.tick(MIN);
  await ready(c, "t1");
  assert.equal(c.log.uploaded.length, 0, "falta una cuenta: la pieza no cambia");
  await ready(c, "t2");
  assert.equal(c.st.post.status, "PUBLISHED");
  assert.deepEqual(c.log.uploaded.map((u) => u.itemId), ["pieza1"]);
  assert.equal(c.log.uploaded[0].at.getTime(), c.clock.now.getTime());
});

test("una publicación parcial no cambia la pieza; al completarse el reintento, sí", async () => {
  const c = setup({ contentItemId: "pieza1" });
  c.q.start.ig = [{ state: "DONE", externalPostId: "x", permalink: "https://x/ig" }];
  c.q.start.fb = [{ state: "FAILED", ...F({ reason: "no", retriable: true }) }];
  await c.pub.publish("o1", "p1");
  assert.equal(c.st.post.status, "PUBLISHING", "hay un reintento pendiente");
  assert.equal(c.log.uploaded.length, 0);
  c.tick(6 * MIN);
  c.q.start.fb = [{ state: "DONE", externalPostId: "y", permalink: "https://x/fb" }];
  await c.pub.runDueTarget("o1", "p1", "t2");
  assert.equal(c.st.post.status, "PUBLISHED");
  assert.deepEqual(c.log.uploaded.map((u) => u.itemId), ["pieza1"]);
});

test("una publicación que queda fallida del todo no cambia la pieza", async () => {
  const c = setup({ contentItemId: "pieza1" });
  c.q.start.ig = [{ state: "FAILED", ...F({ reason: "rechazado" }) }];
  c.q.start.fb = [{ state: "FAILED", ...F({ reason: "rechazado" }) }];
  await c.pub.publish("o1", "p1");
  assert.equal(c.st.post.status, "FAILED");
  assert.equal(c.log.uploaded.length, 0);
});

test("sin pieza vinculada no se toca ninguna pieza", async () => {
  const c = setup({ contentItemId: null });
  await c.pub.publish("o1", "p1");
  c.tick(MIN);
  await ready(c, "t1");
  await ready(c, "t2");
  assert.equal(c.st.post.status, "PUBLISHED");
  assert.equal(c.log.uploaded.length, 0);
});

test("si no se puede actualizar la pieza, la publicación igual queda publicada y el archivo se borra", async () => {
  const c = setup({ contentItemId: "pieza1", uploadFails: true });
  await c.pub.publish("o1", "p1");
  c.tick(MIN);
  await ready(c, "t1");
  await ready(c, "t2");
  assert.equal(c.st.post.status, "PUBLISHED");
  assert.equal(await has(c), false);
  assert.ok(c.log.errors.includes("calendar"));
});
