// Fase 0 multi-red: los procesos que recorren cuentas solo reciben redes atendidas, y el filtro está EN LA CONSULTA
// (un filtro que solo existe en el simulador no protege nada). El cliente simulado aplica el `where` real que recibe.
import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { AccessCheck } from "./access-check.ts";
// @ts-expect-error node --test carga el .ts directo
import { MetricsCollector } from "./metrics-collector.ts";
// @ts-expect-error node --test carga el .ts directo
import { createPrismaAccessDb } from "./access-db.factory.ts";
// @ts-expect-error node --test carga el .ts directo
import { createPrismaMetricsDb } from "./metrics-db.factory.ts";
// @ts-expect-error node --test carga el .ts directo
import { ENABLED_NETWORKS } from "./networks.ts";

type Row = Record<string, unknown> & { network: string; status: string };
type Cond = Record<string, unknown>;

const cmp = (a: unknown, b: unknown, nullsFirst: boolean): number => {
  if (a === null || b === null) return a === b ? 0 : (a === null) === nullsFirst ? -1 : 1;
  return (a as Date).getTime() - (b as Date).getTime();
};

/** Aplica status, network, OR y orden como lo haría MySQL (nulos primero en ascendente) y respeta `take`. */
function fakeClient(rows: Row[]) {
  const calls: { where: Cond; take: number }[] = [];
  const matches = (r: Row, w: Cond): boolean => {
    if (w.status !== undefined && r.status !== w.status) return false;
    const net = w.network as { in?: string[] } | string | undefined;
    if (typeof net === "string" && r.network !== net) return false;
    if (net && typeof net === "object" && net.in && !net.in.includes(r.network)) return false;
    if (Array.isArray(w.OR) && !(w.OR as Cond[]).some((c) => Object.entries(c).every(([k, v]) => (v === null ? r[k] === null : r[k] !== null && (r[k] as Date) < (v as { lt: Date }).lt)))) return false;
    return true;
  };
  const client = {
    socialAccount: {
      async findMany(args: { where: Cond; orderBy: unknown; take: number; select: unknown }) {
        calls.push({ where: args.where, take: args.take });
        const keys = (Array.isArray(args.orderBy) ? args.orderBy : [args.orderBy]).map((o: Record<string, unknown>) => Object.keys(o)[0]);
        return rows
          .filter((r) => matches(r, args.where))
          .sort((a, b) => {
            for (const k of keys) { const c = cmp(a[k] ?? null, b[k] ?? null, true); if (c !== 0) return c; }
            return 0;
          })
          .slice(0, args.take);
      },
    },
  };
  return { client: client as never, calls };
}

const foreign = (i: number): Row => ({ id: `x${i}`, organizationId: "o1", contentClientId: "c1", name: `ajena${i}`, network: i % 2 ? "TIKTOK" : "YOUTUBE", status: "CONNECTED", accessTokenEnc: `FOREIGN${i}`, externalId: `e${i}`, scopes: "", tokenCheckedAt: null, insightsCheckedAt: null, createdAt: new Date(2026, 0, 1) });
const meta = (id: string, network: string, days: number): Row => ({ id, organizationId: "o1", contentClientId: "c1", name: id, network, status: "CONNECTED", accessTokenEnc: `META_${id}`, externalId: `e${id}`, scopes: "instagram_basic,instagram_manage_insights,pages_read_engagement,read_insights", tokenCheckedAt: new Date(Date.UTC(2026, 10, 1 + days)), insightsCheckedAt: new Date(Date.UTC(2026, 10, 1 + days)), createdAt: new Date(2026, 0, 2) });
const NOW = new Date("2026-12-10T12:00:00Z");
const mixed = (): Row[] => [...Array.from({ length: 300 }, (_, i) => foreign(i)), meta("m1", "INSTAGRAM", 1), meta("m2", "FACEBOOK", 2), meta("m3", "INSTAGRAM", 3)];

test("la consulta de revisión de acceso lleva el filtro por red (contrato del where real)", async () => {
  const { client, calls } = fakeClient(mixed());
  await createPrismaAccessDb(client).accountsToCheck(NOW, 51);
  assert.deepEqual(calls[0].where.network, { in: [...ENABLED_NETWORKS] });
});

test("la consulta de medición lleva el filtro por red, con y sin alcance de marca", async () => {
  const { client, calls } = fakeClient(mixed());
  const db = createPrismaMetricsDb(client);
  await db.accountsToMeasure(11, NOW, undefined);
  await db.accountsToMeasure(6, NOW, { orgId: "o1", clientId: "c1" });
  assert.deepEqual(calls[0].where.network, { in: [...ENABLED_NETWORKS] });
  assert.deepEqual(calls[1].where.network, { in: [...ENABLED_NETWORKS] });
});

test("300 cuentas ajenas + 3 de Meta: el lote de revisión de acceso contiene las 3 de Meta y Meta nunca recibe un token ajeno", async () => {
  const { client } = fakeClient(mixed());
  const real = createPrismaAccessDb(client);
  const tokens: string[] = [];
  const checked: string[] = [];
  const db = { ...real, markChecked: async (_o: string, id: string) => void checked.push(id), flagReconnect: async () => false, markWarned: async () => false, notify: async () => {} };
  const r = await new AccessCheck({
    db,
    debug: async (t: string) => (tokens.push(t), { valid: true, expiresAt: null, dataAccessExpiresAt: null }),
    open: (b: string) => b,
    sendEmail: async () => ({}),
    audit: async () => {},
    contactEmail: "x@y.z",
    now: () => NOW,
    batchSize: 50,
  }).run();
  assert.deepEqual(checked.sort(), ["m1", "m2", "m3"]);
  assert.equal(r.checked, 3);
  assert.equal(tokens.length, 3);
  assert.ok(tokens.every((t) => t.startsWith("META_")), "ningún token ajeno llega a debug_token");
});

test("lote mixto de medición: solo se miden FACEBOOK e INSTAGRAM; el resto ni se abre ni se lee", async () => {
  const { client } = fakeClient(mixed());
  const real = createPrismaMetricsDb(client);
  const opened: string[] = [];
  const claimed: string[] = [];
  const read: string[] = [];
  const db = { ...real, claim: async (_o: string, id: string) => (claimed.push(id), true), setStatus: async () => {}, flagReconnect: async () => {}, saveDaily: async () => {}, storedPosts: async () => [], savePost: async () => {}, syncVideos: async () => {} };
  const insights = {
    readAccount: async (_n: string, ext: string) => (read.push(ext), { ok: true, followers: 1, mediaCount: 1, reach: 1 }),
    listMedia: async () => ({ ok: true, items: [] }),
    readMedia: async () => ({ ok: true, views: 1, reach: 1, saves: 0, shares: 0, interactions: 0 }),
  };
  await new MetricsCollector({ db, insights: insights as never, open: (b: string) => (opened.push(b), b), now: () => NOW, maxAccounts: 10 }).run();
  assert.deepEqual(read.sort(), ["em1", "em2", "em3"]);
  assert.equal(claimed.length, 0);
  assert.ok(opened.length === 3 && opened.every((b) => b.startsWith("META_")));
});

test("sin el filtro la prueba falla: el simulador sí deja pasar cuentas ajenas si la consulta no filtra", async () => {
  const { client } = fakeClient(mixed());
  const rows = await (client as { socialAccount: { findMany: (a: unknown) => Promise<Row[]> } }).socialAccount.findMany({ where: { status: "CONNECTED" }, orderBy: { tokenCheckedAt: "asc" }, take: 5, select: {} });
  assert.ok(rows.every((r) => !["FACEBOOK", "INSTAGRAM"].includes(r.network)), "el lote sin filtro se llena de ajenas");
});
