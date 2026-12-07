import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's native TypeScript runner requires an explicit extension.
import { postKind, startPeriod, filterByClient, restoreClient, bestAndWorst, customRange, presetRange, splitRange, byDuration, byWeekday, change, findings, groupBy, heatmap, platformCompare, sortVideos, splitPeriod, timeline, totals } from "./video-dashboard.ts";

const NOW = Date.UTC(2026, 11, 7, 12); // lunes 7 dic 2026
const day = (n: number) => new Date(NOW - n * 86_400_000).toISOString();
const v = (id: string, o: Record<string, unknown> = {}) => ({
  id, title: id, platform: "TikTok", publishedAt: day(1), reach: null, views: null, shares: null, saves: null,
  comments: null, engagementPct: null, hookType: null, format: null, durationSeconds: null, contentClientId: null as string | null, ...o,
});

test("separa el periodo actual del anterior; sin fecha solo cuenta en «todo»", () => {
  const list = [v("a", { publishedAt: day(2) }), v("b", { publishedAt: day(10) }), v("c", { publishedAt: day(20) }), v("d", { publishedAt: null })];
  const p = splitPeriod(list, 7, NOW);
  assert.deepEqual(p.current.map(x => x.id), ["a"]);
  assert.deepEqual(p.previous.map(x => x.id), ["b"]);
  assert.equal(splitPeriod(list, null, NOW).current.length, 4);
});

test("la interacción total se pondera por alcance y solo usa videos con alcance", () => {
  const t = totals([v("a", { reach: 100, shares: 5, saves: 5, views: 300 }), v("b", { reach: 900, shares: 0, saves: 10, views: 50 }), v("c", { views: 10, shares: 99 })]);
  assert.equal(t.engagementPct, 2); // (10 + 10) / 1000
  assert.equal(t.views, 360);
  assert.equal(t.withReach, 2);
  assert.equal(totals([]).engagementPct, null);
});

test("cambio porcentual sin base no inventa cifra", () => {
  assert.equal(change(150, 100), 50);
  assert.equal(change(10, 0), null);
  assert.equal(change(null, 5), null);
});

test("serie diaria de 7 puntos que suma vistas del día", () => {
  const s = timeline([v("a", { publishedAt: day(0), views: 10 }), v("b", { publishedAt: day(0), views: 5 })], presetRange(7, NOW));
  assert.equal(s.length, 8); // de hace 7 días a hoy, ambos incluidos
  assert.equal(s.at(-1)!.views, 15);
  assert.equal(s.at(-1)!.count, 2);
  assert.equal(timeline([], presetRange(7, NOW)).length, 0);
});

test("serie semanal desde 90 días", () => {
  const s = timeline([v("a", { publishedAt: day(0), views: 1 })], presetRange(90, NOW));
  assert.ok(s.length >= 13 && s.length <= 14);
});

test("grupos ordenados por interacción; vacíos van a «Sin dato»", () => {
  const g = groupBy([v("a", { platform: "IG", reach: 100, shares: 10 }), v("b", { platform: "TikTok", reach: 100, shares: 1 }), v("c", { platform: "" })], x => x.platform);
  assert.deepEqual(g.map(x => x.key), ["IG", "TikTok", "Sin dato"]);
});

test("día de la semana y tramos de duración", () => {
  const w = byWeekday([v("a", { publishedAt: new Date(NOW).toISOString(), views: 40 })]);
  assert.equal(w[0].day, "Lun");
  assert.equal(w[0].avgViews, 40);
  const d = byDuration([v("a", { durationSeconds: 10 }), v("b", { durationSeconds: 45 }), v("c", { durationSeconds: 90 })]);
  assert.deepEqual(d.map(x => x.count), [1, 0, 1, 1]);
});

test("mejor y peor 20 % no se solapan con pocos videos", () => {
  assert.deepEqual(bestAndWorst([v("a", { engagementPct: 3 })]).worst, []);
  const r = bestAndWorst(["a", "b", "c", "d", "e", "f"].map((id, i) => v(id, { engagementPct: i })));
  assert.deepEqual(r.best.map(x => x.id), ["f", "e"]);
  assert.deepEqual(r.worst.map(x => x.id), ["a", "b"]);
});

test("conclusiones: solo con muestras suficientes", () => {
  assert.deepEqual(findings([v("a", { reach: 10, shares: 1 })]), []);
  const list = [
    v("a", { platform: "IG", reach: 100, shares: 10 }), v("b", { platform: "IG", reach: 100, shares: 10 }),
    v("c", { platform: "TikTok", reach: 100, shares: 1 }), v("d", { platform: "TikTok", reach: 100, shares: 1 }),
  ];
  assert.match(findings(list).join(" "), /En «IG»/);
});

test("orden con vacíos al final en ambas direcciones", () => {
  const list = [v("a", { views: 5 }), v("b"), v("c", { views: 9 })];
  assert.deepEqual(sortVideos(list, "views", "desc").map(x => x.id), ["c", "a", "b"]);
  assert.deepEqual(sortVideos(list, "views", "asc").map(x => x.id), ["a", "c", "b"]);
});

test("mapa de calor en hora de Cancún: lunes 02:00 UTC es domingo noche", () => {
  const cells = heatmap([v("a", { publishedAt: new Date(Date.UTC(2026, 11, 7, 2)).toISOString(), views: 30 })]);
  const hit = cells.find(c => c.count === 1)!;
  assert.equal(hit.day, 6); // domingo
  assert.equal(hit.band, 3); // noche (21:00)
  assert.equal(hit.avgViews, 30);
  assert.equal(cells.length, 28);
});

test("comparativa por plataforma usa medias por video", () => {
  const rows = platformCompare([v("a", { platform: "IG", views: 100, reach: 50 }), v("b", { platform: "IG", views: 300, reach: 150 }), v("c", { platform: "FB", views: 10 })]);
  assert.equal(rows[0].platform, "IG");
  assert.equal(rows[0].avgViews, 200);
  assert.equal(rows[0].avgReach, 100);
});

test("los «me gusta» se suman cuando existen", () => {
  assert.equal(totals([v("a", { likes: 4 }), v("b")]).likes, 4);
});

test("rango personalizado en días de Cancún, ambos incluidos", () => {
  const r = customRange("2026-11-01", "2026-11-30")!;
  assert.equal(new Date(r.from!).toISOString(), "2026-11-01T05:00:00.000Z");
  assert.equal(new Date(r.to).toISOString(), "2026-12-01T04:59:59.999Z");
  assert.equal(customRange("2026-12-01", "2026-11-01"), null);
  assert.equal(customRange("ayer", "hoy"), null);
  const list = [v("a", { publishedAt: "2026-11-15T12:00:00Z" }), v("b", { publishedAt: "2026-10-15T12:00:00Z" }), v("c", { publishedAt: "2026-12-02T12:00:00Z" })];
  const p = splitRange(list, r);
  assert.deepEqual(p.current.map(x => x.id), ["a"]);
  assert.deepEqual(p.previous.map(x => x.id), ["b"]);
});

test("consulta de redes para el mismo periodo que la pantalla", async () => {
  // @ts-expect-error Node's native TypeScript runner requires an explicit extension.
  const { socialQuery } = await import("./video-dashboard.ts");
  const c = { from: "2026-11-01", to: "2026-11-30" };
  assert.deepEqual(socialQuery("30", c, NOW), { report: "dias=30", ranking: "desde=2026-11-08&hasta=2026-12-07", label: "los últimos 30 días" });
  assert.equal(socialQuery("custom", c, NOW).ranking, "desde=2026-11-01&hasta=2026-11-30");
  assert.match(socialQuery("custom", c, NOW).label, /^del 1 nov/);
  assert.equal(socialQuery("all", c, NOW).ranking, "");
  assert.match(socialQuery("all", c, NOW).report, /^desde=2016-12-\d\d&hasta=2026-12-07$/);
});

test("filtro por cliente: todos, sin cliente o uno concreto", () => {
  const list = [v("a", { contentClientId: "c1" }), v("b", { contentClientId: null }), v("c", { contentClientId: "c2" })];
  assert.equal(filterByClient(list, "all").length, 3);
  assert.deepEqual(filterByClient(list, "none").map(x => x.id), ["b"]);
  assert.deepEqual(filterByClient(list, "c2").map(x => x.id), ["c"]);
});

test("el cliente guardado solo se restaura si sigue existiendo", () => {
  assert.equal(restoreClient("c1", ["c1", "c2"]), "c1");
  assert.equal(restoreClient("borrado", ["c1"]), "all");
  assert.equal(restoreClient("none", []), "none");
  assert.equal(restoreClient(null, ["c1"]), "all");
});

test("startPeriod: 30 días si hay videos, si no 90, si no todo el historial", () => {
  assert.equal(startPeriod([v("a", { publishedAt: day(5) })], NOW), "30");
  assert.equal(startPeriod([v("a", { publishedAt: day(45) })], NOW), "90");
  assert.equal(startPeriod([v("a", { publishedAt: day(200) })], NOW), "all");
  assert.equal(startPeriod([], NOW), "all");
  assert.equal(startPeriod([v("a", { publishedAt: null })], NOW), "all");
});

test("postKind: el tipo que dio la red; sin medición, lo registrado a mano es un video", () => {
  assert.equal(postKind("Carrusel"), "Carrusel");
  assert.equal(postKind(null), "Video");
  assert.equal(postKind("  "), "Video");
});

test("findings compara tipos de publicación cuando uno destaca", () => {
  const rows = [
    v("c1", { kind: "Carrusel", reach: 100, shares: 10, saves: 10 }), v("c2", { kind: "Carrusel", reach: 100, shares: 10, saves: 10 }),
    v("f1", { kind: "Foto", reach: 100, shares: 1, saves: 0 }), v("f2", { kind: "Foto", reach: 100, shares: 1, saves: 0 }),
  ].map(r => ({ ...r, engagementPct: (Number(r.shares) + Number(r.saves)) / Number(r.reach) * 100 }));
  assert.ok(findings(rows).some(f => f.startsWith("El tipo «Carrusel»")), findings(rows).join(" | "));
});
