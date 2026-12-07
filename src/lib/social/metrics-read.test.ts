import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { MetricsRead } from "./metrics-read.ts";

const post = (id: string, o: Record<string, unknown> = {}) => ({ id: `row-${id}`, externalId: id, accountId: "a1", network: "INSTAGRAM", mediaType: "REEL", permalink: `https://i/${id}`, caption: null, thumbnailUrl: null, publishedAt: new Date("2026-11-01T00:00:00Z"), views: null, reach: null, likes: null, comments: null, saves: null, shares: null, interactions: null, ...o });
function svc(o: { posts?: ReturnType<typeof post>[]; links?: { externalPostId: string; contentItemId: string | null }[]; accounts?: { id: string; network: string; name: string; insightsStatus: string | null; insightsCheckedAt: Date | null }[] } = {}) {
  const calls: string[] = [];
  const db = {
    posts: async (org: string, client: string) => (calls.push(`posts:${org}:${client}`), o.posts ?? []),
    accounts: async (org: string, client: string) => (calls.push(`accounts:${org}:${client}`), o.accounts ?? [{ id: "a1", network: "INSTAGRAM", name: "noxy.digital", insightsStatus: "OK", insightsCheckedAt: new Date("2026-11-02T00:00:00Z") }]),
    dailies: async (org: string, client: string) => (calls.push(`dailies:${org}:${client}`), []),
    pieceLinks: async (org: string, client: string) => (calls.push(`links:${org}:${client}`), o.links ?? []),
  };
  return { s: new MetricsRead(db), calls };
}

test("el ranking consulta siempre con la organización y la marca", async () => {
  const { s, calls } = svc();
  await s.ranking("o1", "c1", "views");
  assert.deepEqual([...calls].sort(), ["accounts:o1:c1", "links:o1:c1", "posts:o1:c1"]);
});
test("ordena, calcula la interacción y marca «fuera del CRM» lo que no tiene pieza", async () => {
  const { s } = svc({
    posts: [post("m1", { views: 10, reach: 100, interactions: 5 }), post("m2", { views: 90, reach: 50, interactions: 5 })],
    links: [{ externalPostId: "m1", contentItemId: "piece1" }],
  });
  const r = await s.ranking("o1", "c1", "views");
  assert.deepEqual(r.body.rows.map((x) => [x.externalId, x.fromCrm, x.contentItemId, x.engagementPct]), [["m2", false, null, 10], ["m1", true, "piece1", 5]]);
});
test("publicación de Facebook «página_post» enlaza con el id corto que guardó el CRM", async () => {
  const { s } = svc({ posts: [post("pg1_p9", { network: "FACEBOOK", views: 1 })], links: [{ externalPostId: "p9", contentItemId: "piece9" }] });
  const r = await s.ranking("o1", "c1", "views");
  assert.equal(r.body.rows[0].contentItemId, "piece9");
});
test("sin dato queda null (la celda dirá «—»), no 0", async () => {
  const { s } = svc({ posts: [post("m1")] });
  const r = await s.ranking("o1", "c1", "views");
  assert.equal(r.body.rows[0].views, null);
  assert.equal(r.body.rows[0].engagementPct, null);
});
test("estado de medición de cada cuenta en español, sin tokens", async () => {
  const { s } = svc({ accounts: [
    { id: "a1", network: "INSTAGRAM", name: "x", insightsStatus: "NO_PERMISSION", insightsCheckedAt: null },
    { id: "a2", network: "FACEBOOK", name: "y", insightsStatus: null, insightsCheckedAt: null },
  ] });
  const r = await s.ranking("o1", "c1", "views");
  assert.match(r.body.accounts[0].text, /permiso de estadísticas/);
  assert.equal(r.body.accounts[1].status, "PENDING");
  assert.ok(!JSON.stringify(r.body).toLowerCase().includes("token"));
});

test("el reporte consulta con organización y marca y devuelve el periodo pedido", async () => {
  const { s, calls } = svc({ posts: [post("m1", { publishedAt: new Date("2026-11-20T00:00:00Z"), views: 4 })] });
  const r = await s.report("o1", "c1", 30, new Date("2026-11-30T10:00:00Z"));
  assert.deepEqual([...calls].sort(), ["dailies:o1:c1", "posts:o1:c1"]);
  assert.equal(r.body.period.days, 30);
  assert.equal(r.body.totals.views, 4);
});

test("una cuenta de red no atendida muestra «Red no disponible» en vez de «aún sin medir»; Meta no cambia", async () => {
  const { s } = svc({ accounts: [
    { id: "t1", network: "TIKTOK", name: "ajena", insightsStatus: null, insightsCheckedAt: null },
    { id: "a2", network: "FACEBOOK", name: "Pagina", insightsStatus: null, insightsCheckedAt: null },
  ] });
  const r = await s.ranking("o1", "c1", "views");
  assert.equal(r.body.accounts[0].text, "Red no disponible");
  assert.equal(r.body.accounts[0].checkedAt, null);
  assert.match(r.body.accounts[1].text, /Aún sin medir/);
});

test("el ranking con periodo solo trae lo publicado dentro (días UTC, ambos incluidos)", async () => {
  const { s } = svc({ posts: [post("a", { publishedAt: new Date("2026-11-01T10:00:00Z") }), post("b", { publishedAt: new Date("2026-11-30T23:59:00Z") }), post("c", { publishedAt: new Date("2026-12-01T00:00:00Z") })] });
  const r = await s.ranking("o1", "c1", "views", 50, { from: new Date("2026-11-01T00:00:00Z"), to: new Date("2026-11-30T00:00:00Z") });
  assert.deepEqual(r.body.rows.map((x: { externalId: string }) => x.externalId).sort(), ["a", "b"]);
});
