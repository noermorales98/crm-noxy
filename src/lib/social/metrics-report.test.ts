import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error node --test carga el .ts directo
import { buildReport, isReportDays, pdfFileName, pdfText, periodOf, sumOrNull, periodFromDates } from "./metrics-report.ts";

const NOW = new Date("2026-11-30T15:00:00Z");
const period = periodOf(30, NOW);
const post = (id: string, day: string, o: Record<string, unknown> = {}) => ({ id, network: "INSTAGRAM", mediaType: "REEL", caption: null, permalink: null, publishedAt: new Date(`${day}T12:00:00Z`), views: null, reach: null, likes: null, comments: null, saves: null, shares: null, interactions: null, ...o });
const daily = (network: string, day: string, followers: number | null, reach: number | null) => ({ network, day: new Date(`${day}T00:00:00Z`), followers, reach });

test("el periodo de 30 días termina hoy (UTC) e incluye hoy", () => {
  assert.equal(period.to.toISOString(), "2026-11-30T00:00:00.000Z");
  assert.equal(period.from.toISOString(), "2026-11-01T00:00:00.000Z");
  assert.equal(buildReport({ period, dailies: [], posts: [] }).period.days, 30);
});
test("solo se aceptan periodos de 7, 30 o 90 días", () => {
  for (const ok of [7, 30, 90]) assert.equal(isReportDays(ok), true, String(ok));
  for (const bad of [0, -7, 365, 8, NaN]) assert.equal(isReportDays(bad), false, String(bad));
  assert.equal(isReportDays(30), true);
  assert.equal(isReportDays(15), false);
  assert.equal(isReportDays("30"), false);
});
test("totales: suman lo entregado; sin ningún dato queda null, no 0", () => {
  const r = buildReport({ period, dailies: [], posts: [post("a", "2026-11-05", { views: 10, likes: 3 }), post("b", "2026-11-06", { views: 5 })] });
  assert.equal(r.totals.posts, 2);
  assert.equal(r.totals.views, 15);
  assert.equal(r.totals.likes, 3);
  assert.equal(r.totals.reach, null);
  assert.equal(r.totals.saves, null);
  assert.equal(sumOrNull([null, null]), null);
  assert.equal(sumOrNull([0, null]), 0);
});
test("fuera del periodo no cuenta (ni antes ni después)", () => {
  const r = buildReport({ period, dailies: [daily("INSTAGRAM", "2026-10-31", 5, 1)], posts: [post("viejo", "2026-10-31", { views: 99 }), post("dentro", "2026-11-30", { views: 1 }), post("futuro", "2026-12-01", { views: 50 })] });
  assert.equal(r.totals.views, 1);
  assert.equal(r.followers.length, 0);
});
test("seguidores por red: primero, último y cambio; con un solo punto el cambio es null", () => {
  const r = buildReport({ period, posts: [], dailies: [daily("INSTAGRAM", "2026-11-03", 100, 5), daily("INSTAGRAM", "2026-11-01", 90, 4), daily("FACEBOOK", "2026-11-02", 50, null)] });
  type F = { first: number | null; last: number | null; delta: number | null; points: { day: string }[] };
  const ig = r.followers.find((f: { network: string }) => f.network === "INSTAGRAM") as F;
  assert.deepEqual([ig.first, ig.last, ig.delta], [90, 100, 10]);
  assert.deepEqual(ig.points.map((p: { day: string }) => p.day), ["2026-11-01", "2026-11-03"]);
  const fb = r.followers.find((f: { network: string }) => f.network === "FACEBOOK") as F;
  assert.equal(fb.delta, null);
});
test("alcance diario suma las redes del mismo día y omite los días sin dato", () => {
  const r = buildReport({ period, posts: [], dailies: [daily("INSTAGRAM", "2026-11-02", 1, 5), daily("FACEBOOK", "2026-11-02", 1, 7), daily("FACEBOOK", "2026-11-03", 1, null)] });
  assert.deepEqual(r.reachDaily, [{ day: "2026-11-02", value: 12 }]);
});
test("por tipo: cuenta, vistas e interacción media", () => {
  const r = buildReport({ period, dailies: [], posts: [post("a", "2026-11-05", { views: 10, reach: 100, interactions: 10 }), post("b", "2026-11-06", { views: 20, reach: 100, interactions: 20 }), post("c", "2026-11-07", { mediaType: "IMAGE" })] });
  assert.deepEqual(r.byType[0], { network: "INSTAGRAM", mediaType: "REEL", posts: 2, views: 30, engagementPct: 15 });
  assert.deepEqual(r.byType[1], { network: "INSTAGRAM", mediaType: "IMAGE", posts: 1, views: null, engagementPct: null });
});
test("las mejores por vistas: los sin dato van al final y respeta el tope", () => {
  const r = buildReport({ period, dailies: [], topN: 2, posts: [post("sin", "2026-11-05"), post("bajo", "2026-11-06", { views: 1 }), post("alto", "2026-11-07", { views: 9 })] });
  assert.deepEqual(r.top.map((t: { id: string }) => t.id), ["alto", "bajo"]);
});

test("nombre del PDF: sin acentos ni símbolos y con el periodo", () => {
  const r = buildReport({ period, dailies: [], posts: [] });
  assert.equal(pdfFileName("Kmorfin · Reconstructing Lives!", r), "reporte-redes-kmorfin-reconstructing-lives-2026-11-01_2026-11-30.pdf");
  assert.equal(pdfFileName("¡¿?!", r), "reporte-redes-marca-2026-11-01_2026-11-30.pdf");
  assert.equal(pdfFileName("Café Ñandú", r), "reporte-redes-cafe-nandu-2026-11-01_2026-11-30.pdf");
});

test("texto del PDF: conserva acentos y puntuación, quita emoji y saltos de línea", () => {
  assert.equal(pdfText("Reconstruyendo vidas 💪🔥 — ñandú\ny más…"), "Reconstruyendo vidas — ñandú y más…");
  assert.equal(pdfText("🔥🔥"), "");
});

test("borde superior: lo publicado a las 00:00 UTC del día siguiente al periodo no entra, y el último instante del último día sí", () => {
  const fuera = { ...post("fuera", "2026-11-30", { views: 9 }), publishedAt: new Date("2026-12-01T00:00:00Z") };
  const dentro = { ...post("dentro", "2026-11-30", { views: 1 }), publishedAt: new Date("2026-11-30T23:59:59Z") };
  const r = buildReport({ period, posts: [fuera, dentro], dailies: [daily("INSTAGRAM", "2026-12-01", 7, 7)] });
  assert.equal(r.totals.views, 1);
  assert.equal(r.followers.length, 0);
});
test("alcance diario sale ordenado por día aunque lleguen desordenados", () => {
  const r = buildReport({ period, posts: [], dailies: [daily("INSTAGRAM", "2026-11-03", 1, 3), daily("INSTAGRAM", "2026-11-02", 1, 2)] });
  assert.deepEqual(r.reachDaily.map((d: { day: string }) => d.day), ["2026-11-02", "2026-11-03"]);
});
test("mejores: una publicación con 0 vistas va antes que una sin dato; sin tope pedido salen 5; el empate conserva el orden", () => {
  const a = buildReport({ period, dailies: [], posts: [post("sin", "2026-11-05"), post("cero", "2026-11-06", { views: 0 })] });
  assert.deepEqual(a.top.map((t: { id: string }) => t.id), ["cero", "sin"]);
  const many = Array.from({ length: 8 }, (_, i) => post(`p${i}`, "2026-11-05", { views: 10 }));
  const b = buildReport({ period, dailies: [], posts: many });
  assert.deepEqual(b.top.map((t: { id: string }) => t.id), ["p0", "p1", "p2", "p3", "p4"]);
});

test("rango a medida: válido, al revés, mal escrito o demasiado largo", () => {
  const p = periodFromDates("2026-11-01", "2026-11-30")!;
  assert.equal(p.from.toISOString(), "2026-11-01T00:00:00.000Z");
  assert.equal(periodFromDates("2026-12-01", "2026-11-01"), null);
  assert.equal(periodFromDates("2026-11-1", "2026-11-30"), null);
  assert.equal(periodFromDates(undefined, "2026-11-30"), null);
  assert.equal(periodFromDates("2000-01-01", "2026-11-30"), null);
});
