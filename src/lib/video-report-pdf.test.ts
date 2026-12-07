import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's native TypeScript runner requires an explicit extension.
import { buildVideoReportPdf, compact, fit, reportFileName } from "./video-report-pdf.ts";
// @ts-expect-error Node's native TypeScript runner requires an explicit extension.
import { DEFAULT_BRANDING } from "./report-branding.ts";

// PNG de 1×1 px.
const PNG = { data: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", w: 1, h: 1, format: "PNG" as const };
const input = (o: Record<string, unknown> = {}) => ({
  branding: DEFAULT_BRANDING, agencyLogo: PNG, clientLogo: null, clientName: "Café Luna", periodLabel: "los últimos 30 días",
  generatedAt: new Date("2026-12-07T12:00:00Z"),
  kpis: [{ label: "Videos", value: "12" }, { label: "Vistas", value: "8,4 mil", note: "▲ 12 %" }, { label: "Personas alcanzadas", value: "3,1 mil" }, { label: "Tasa de interacción", value: "2,4 %" }],
  summary: "Fue un buen mes: los videos cortos con una pregunta al inicio funcionaron mejor.",
  ideas: ["Empieza los videos con una pregunta.", "Publica entre semana por la noche."],
  timeline: Array.from({ length: 30 }, (_, i) => ({ label: `${i + 1} nov`, views: (i * 37) % 400 })),
  platforms: [{ label: "Instagram", value: 5000, color: "#8A3AB9" }, { label: "Facebook", value: 3400, color: "#1877F2" }],
  types: [{ label: "Reel", network: "Instagram", posts: 6, avg: 900 }],
  top: Array.from({ length: 5 }, (_, i) => ({ title: `Video ${i + 1} con un título bastante largo para ver el corte`, platform: "Instagram", date: "03/11/2026", views: "1,2 mil", engagement: "3,1 %", color: "#8A3AB9", image: i === 0 ? PNG : null })),
  sections: { summary: true, ideas: true, top: true },
  ...o,
});

test("genera el PDF completo: portada, resumen, destacadas e ideas", async () => {
  const doc = await buildVideoReportPdf(input());
  assert.ok(doc.getNumberOfPages() >= 4);
  const bytes = doc.output("arraybuffer") as ArrayBuffer;
  assert.ok(bytes.byteLength > 5000);
});

test("sin secciones opcionales ni datos, sigue generándose", async () => {
  const doc = await buildVideoReportPdf(input({ agencyLogo: null, summary: "", ideas: [], timeline: [], platforms: [], types: [], top: [], sections: { summary: false, ideas: false, top: false } }));
  assert.ok(doc.getNumberOfPages() >= 2);
});

test("nombre de archivo y encaje de imágenes", () => {
  assert.equal(reportFileName("Café Luna", new Date("2026-12-07T12:00:00Z")), "reporte-contenido-cafe-luna-2026-12-07.pdf");
  assert.deepEqual(fit({ w: 200, h: 100 }, 20, 20), { w: 20, h: 10 });
});

test("números abreviados en español", () => {
  assert.equal(compact(950), "950");
  assert.equal(compact(5000), "5 mil");
  assert.equal(compact(8400), "8.4 mil");
  assert.equal(compact(2_500_000), "2.5 M");
});
