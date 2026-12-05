import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { MetricsCollector } from "./metrics-collector.ts";

const NOW = new Date("2026-11-10T12:00:00Z");
const D = 86_400_000;
type Acc = { id: string; orgId: string; clientId: string; network: string; externalId: string; tokenEnc: string | null; scopes: string | null };
const ig = (o: Partial<Acc> = {}): Acc => ({ id: "a1", orgId: "o1", clientId: "c1", network: "INSTAGRAM", externalId: "ig1", tokenEnc: "BOX", scopes: "instagram_basic,instagram_manage_insights", ...o });
const item = (id: string, daysAgo: number) => ({ externalId: id, mediaType: "REEL", publishedAt: new Date(NOW.getTime() - daysAgo * D), permalink: `https://i/${id}`, caption: "x", thumbnailUrl: null, likes: 4, comments: 1, shares: null });

type Fail = { ok: false; kind: string };
function setup(o: { accounts?: Acc[]; items?: ReturnType<typeof item>[]; stored?: { externalId: string; publishedAt: Date; measuredAt: Date | null }[]; account?: unknown; media?: (id: string) => unknown; list?: unknown; syncFails?: boolean } = {}) {
  const log = { status: [] as [string, string][], reconnect: [] as string[], daily: new Map<string, unknown>(), posts: new Map<string, { n: unknown }>(), meta: [] as string[], asked: [] as [number, number][], claimed: [] as string[], leases: [] as number[], synced: [] as string[], scopes: [] as unknown[] };
  const db = {
    accountsToMeasure: async (limit: number, since: Date, scope?: unknown) => (log.asked.push([limit, since.getTime()]), log.scopes.push(scope), o.accounts ?? [ig()]),
    claim: async (_o: string, id: string, _s: Date, at: Date) => (log.claimed.includes(id) ? false : (log.claimed.push(id), log.leases.push(at.getTime()), true)),
    setStatus: async (_o: string, id: string, s: string) => void log.status.push([id, s]),
    flagReconnect: async (_o: string, id: string) => void log.reconnect.push(id),
    saveDaily: async (_o: string, id: string, day: Date, n: unknown) => void log.daily.set(`${id}|${day.toISOString()}`, n),
    storedPosts: async () => o.stored ?? [],
    savePost: async (_o: string, a: Acc, it: { externalId: string }, n: unknown) => void log.posts.set(`${a.id}|${it.externalId}`, { n }),
    syncVideos: async (_o: string, a: Acc) => { if (o.syncFails) throw new Error("x"); log.synced.push(a.id); },
  };
  const insights = {
    readAccount: async () => (log.meta.push("account"), o.account ?? { ok: true, followers: 120, mediaCount: 30, reach: 11 }),
    listMedia: async () => (log.meta.push("list"), o.list ?? { ok: true, items: o.items ?? [item("m1", 2)] }),
    readMedia: async (_n: string, id: string) => (log.meta.push(`media:${id}`), o.media?.(id) ?? { ok: true, views: 23, reach: 10, saves: 0, shares: 0, interactions: 2 }),
  };
  const errors: unknown[] = [];
  const c = new MetricsCollector({ db, insights: insights as never, open: (b: string) => (b === "BOX" ? "PLAIN_TOKEN" : null), now: () => NOW, onError: (_w: string, e: unknown) => void errors.push(e) });
  return { c, log, errors };
}

test("mide: guarda la foto del día y los números de la publicación; me gusta y comentarios vienen de la lista", async () => {
  const { c, log } = setup();
  const r = await c.run();
  assert.deepEqual(r, { accounts: 1, measured: 1, skipped: 0, failed: 0, remaining: false });
  assert.equal(log.daily.size, 1);
  assert.deepEqual(log.posts.get("a1|m1")?.n, { views: 23, reach: 10, likes: 4, comments: 1, saves: 0, shares: 0, interactions: 2 });
  assert.deepEqual(log.status, [["a1", "OK"]]);
});

test("dos pasadas el mismo día dejan una sola foto; otro día, dos", async () => {
  const { c, log } = setup();
  await c.run();
  await c.run();
  assert.equal(log.daily.size, 1);
  const next = new MetricsCollector({ ...(c as unknown as { d: ConstructorParameters<typeof MetricsCollector>[0] }).d, now: () => new Date(NOW.getTime() + D) });
  await next.run();
  assert.equal(log.daily.size, 2);
});

test("cuenta sin permiso de estadísticas: estado claro, ninguna llamada a Meta", async () => {
  const { c, log } = setup({ accounts: [ig({ scopes: "instagram_basic,instagram_content_publish" })] });
  await c.run();
  assert.deepEqual(log.status, [["a1", "NO_PERMISSION"]]);
  assert.deepEqual(log.meta, []);
});

test("publicación ya medida tras su último hito se salta y no se vuelve a pedir", async () => {
  const it = item("m1", 40);
  const { c, log } = setup({ items: [it], stored: [{ externalId: "m1", publishedAt: it.publishedAt, measuredAt: new Date(it.publishedAt.getTime() + 31 * D) }] });
  const r = await c.run();
  assert.equal(r.skipped, 1);
  assert.ok(!log.meta.some((m) => m.startsWith("media:")));
});

test("acceso vencido: la cuenta pasa a reconectar y se marca", async () => {
  const { c, log } = setup({ account: { ok: false, kind: "TOKEN" } as Fail });
  await c.run();
  assert.deepEqual(log.reconnect, ["a1"]);
  assert.deepEqual(log.status, [["a1", "RECONNECT"]]);
});

test("token que no se puede abrir solo anota error: no toca el estado de publicar ni pide reconectar", async () => {
  const { c, log } = setup({ accounts: [ig({ tokenEnc: "CORRUPTO" })] });
  await c.run();
  assert.deepEqual(log.status, [["a1", "ERROR"]]);
  assert.deepEqual(log.reconnect, []);
  assert.deepEqual(log.meta, []);
});

test("solo entran a la pasada las cuentas sin medir en las últimas 20 h, y con más de 10 pendientes queda lo demás", async () => {
  const many = Array.from({ length: 11 }, (_, i) => ig({ id: `a${i}`, externalId: `ig${i}` }));
  const { c, log } = setup({ accounts: many });
  const r = await c.run();
  assert.deepEqual(log.asked[0], [11, NOW.getTime() - 20 * 3_600_000]);
  assert.equal(r.accounts, 10);
  assert.equal(r.remaining, true);
  const { c: c2 } = setup({ accounts: many.slice(0, 3) });
  assert.equal((await c2.run()).remaining, false); // ya convergió: la marca diaria se queda
});

test("límite de tasa a mitad: lo ya guardado se conserva, no se marca error y NO se pide reintento inmediato", async () => {
  const { c, log } = setup({ items: [item("m1", 2), item("m2", 2)], media: (id) => (id === "m2" ? { ok: false, kind: "RATE_LIMIT" } : undefined) });
  const r = await c.run();
  assert.equal(r.remaining, false); // reintentar cada 5 min golpearía a Meta mientras limita
  assert.equal(log.posts.size, 1);
  assert.equal(log.daily.size, 1);
  assert.deepEqual(log.status, []);
});

test("permiso retirado en Meta o falla no clasificada: estado, sin reconectar", async () => {
  const a = setup({ media: () => ({ ok: false, kind: "NO_PERMISSION" }) });
  await a.c.run();
  assert.deepEqual(a.log.status, [["a1", "NO_PERMISSION"]]);
  const b = setup({ list: { ok: false, kind: "UNAVAILABLE" } });
  await b.c.run();
  assert.deepEqual(b.log.status, [["a1", "ERROR"]]);
  assert.deepEqual(b.log.reconnect, []);
});

test("tope de publicaciones por cuenta: el resto queda para la siguiente pasada", async () => {
  const { c, log } = setup({ items: [item("m1", 2), item("m2", 2), item("m3", 2)] });
  const capped = new MetricsCollector({ ...(c as unknown as { d: ConstructorParameters<typeof MetricsCollector>[0] }).d, maxPostsPerAccount: 2 });
  const r = await capped.run();
  assert.equal(r.measured, 2);
  assert.equal(r.remaining, true);
  assert.equal(log.posts.size, 2);
});

test("una excepción con un token dentro no llega a ningún estado guardado", async () => {
  const { c, log, errors } = setup({ media: () => { throw new Error("falló access_token=PLAIN_TOKEN"); } });
  await c.run();
  assert.deepEqual(log.status, [["a1", "ERROR"]]);
  assert.ok(!JSON.stringify([...log.status, ...log.posts, ...log.daily]).includes("PLAIN_TOKEN"));
  assert.equal(errors.length, 1);
});

test("redes que no son Instagram ni Facebook no se tocan", async () => {
  const { c, log } = setup({ accounts: [ig({ network: "TIKTOK" })] });
  await c.run();
  assert.deepEqual(log.meta, []);
  assert.deepEqual(log.status, []);
});

test("dos pasadas a distinta hora del mismo día UTC guardan la foto con la misma fecha", async () => {
  const { c, log } = setup();
  const at = (h: number) => new MetricsCollector({ ...(c as unknown as { d: ConstructorParameters<typeof MetricsCollector>[0] }).d, now: () => new Date(`2026-11-10T${h}:00:00Z`) });
  await at(10).run();
  await at(18).run();
  assert.equal(log.daily.size, 1);
  assert.ok([...log.daily.keys()][0].endsWith("2026-11-10T00:00:00.000Z"));
});

test("compartidos: si insights no los da, se usan los de la lista (Facebook)", async () => {
  const fb = { ...item("p1", 2), shares: 3 };
  const { c, log } = setup({ accounts: [ig({ network: "FACEBOOK", scopes: "read_insights" })], items: [fb as never], media: () => ({ ok: true, views: null, reach: 40, saves: null, shares: null, interactions: null }) });
  await c.run();
  assert.equal((log.posts.get("a1|p1")?.n as { shares: number }).shares, 3);
});

test("con exactamente el máximo de cuentas pendientes no queda nada por hacer", async () => {
  const ten = Array.from({ length: 10 }, (_, i) => ig({ id: `a${i}`, externalId: `ig${i}` }));
  const { c } = setup({ accounts: ten });
  assert.equal((await c.run()).remaining, false);
});

test("actualizar ahora: mide solo la marca pedida, con el corte de 10 min y tope de cuentas", async () => {
  const { c, log } = setup();
  const r = await c.runFor("o1", "c1");
  assert.deepEqual(log.scopes[0], { orgId: "o1", clientId: "c1" });
  assert.deepEqual(log.asked[0], [6, NOW.getTime() - 10 * 60_000]);
  assert.deepEqual([r.accounts, r.measured], [1, 1]);
  assert.equal(log.daily.size, 1);
});

test("actualizar ahora: dos clics a la vez miden la cuenta una sola vez (el segundo ve 0 cuentas)", async () => {
  const { c, log } = setup();
  const [a, b] = await Promise.all([c.runFor("o1", "c1"), c.runFor("o1", "c1")]);
  assert.equal(a.accounts + b.accounts, 1);
  assert.equal(log.meta.filter((m) => m === "account").length, 1);
});

test("actualizar ahora sin permiso de estadísticas: dice el estado y no llama a Meta", async () => {
  const { c, log } = setup({ accounts: [ig({ scopes: "instagram_basic" })] });
  await c.runFor("o1", "c1");
  assert.deepEqual(log.status, [["a1", "NO_PERMISSION"]]);
  assert.deepEqual(log.meta, []);
});

test("actualizar ahora: la reserva es corta (2 min) para que una función cortada no deje la cuenta bloqueada 10 min", async () => {
  const { c, log } = setup();
  await c.runFor("o1", "c1");
  assert.equal(log.leases[0], NOW.getTime() - 8 * 60_000);
});

test("actualizar ahora cuenta como fallidas las cuentas que no se pudieron leer", async () => {
  const noPerm = setup({ accounts: [ig({ scopes: "instagram_basic" })] });
  assert.equal((await noPerm.c.runFor("o1", "c1")).failed, 1);
  const tok = setup({ account: { ok: false, kind: "TOKEN" } as Fail });
  assert.equal((await tok.c.runFor("o1", "c1")).failed, 1);
  const boom = setup({ media: () => { throw new Error("x"); } });
  assert.equal((await boom.c.runFor("o1", "c1")).failed, 1);
  const good = setup();
  assert.equal((await good.c.runFor("o1", "c1")).failed, 0);
});

test("videos registrados: se sincronizan una vez por cuenta, después de medir; si fallan, la medición y el estado OK se conservan", async () => {
  const ok = setup();
  await ok.c.run();
  assert.deepEqual(ok.log.synced, ["a1"]);
  const bad = setup({ syncFails: true });
  const r = await bad.c.run();
  assert.equal(r.measured, 1);
  assert.deepEqual(bad.log.status.at(-1), ["a1", "OK"]);
});
