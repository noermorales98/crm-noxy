import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's native TypeScript runner requires an explicit extension.
import { buildAiReportPrompt, fallbackReport, parseAiReport, statsForAi } from "./video-ai.ts";
// @ts-expect-error Node's native TypeScript runner requires an explicit extension.
import { demoVideos } from "./video-demo.ts";

const NOW = Date.UTC(2026, 11, 7, 18);

test("los datos para la IA traen cifras reales, comparación y quedan acotados", () => {
  const list = demoVideos(NOW);
  const text = statsForAi(list.slice(0, 20), list.slice(20));
  assert.match(text, /^Publicaciones \(videos, fotos, carruseles, historias\): 20 \(periodo anterior: \d+\)/);
  assert.match(text, /Por gancho: /);
  assert.match(text, /Los que mejor funcionaron: «/);
  assert.ok(text.length <= 6000);
  assert.ok(buildAiReportPrompt({ clientName: "Noxy", periodLabel: "los últimos 30 días", stats: text }).includes("Marca: Noxy"));
});

test("lee la respuesta de la IA aunque venga envuelta y descarta lo inválido", () => {
  assert.deepEqual(parseAiReport('```json\n{"resumen":"Buen mes.","ideas":["Publica de noche",3,""]}\n```'), { summary: "Buen mes.", ideas: ["Publica de noche"] });
  assert.equal(parseAiReport("no hay json"), null);
  assert.equal(parseAiReport('{"resumen":"","ideas":[]}'), null);
  assert.equal(parseAiReport("{roto"), null);
});

test("sin IA, el resumen sale de las reglas", () => {
  assert.equal(fallbackReport([]).summary, "En este periodo no hubo publicaciones.");
  assert.match(fallbackReport(demoVideos(NOW)).summary, /se hicieron \d+ publicaciones/);
});
