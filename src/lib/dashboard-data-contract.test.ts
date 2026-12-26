import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// dashboardData.ts importa prisma, que el runner de node no resuelve: el contrato se comprueba sobre el código fuente.
const src = readFileSync(new URL("./dashboardData.ts", import.meta.url), "utf8");
const widgets = readFileSync(new URL("./dashboardWidgets.tsx", import.meta.url), "utf8");

/** El cuerpo de un fetcher: desde `name: async` hasta el siguiente fetcher de primer nivel. */
function fetcher(name: string): string {
  const start = src.indexOf(`\n  ${name}: async`);
  assert.notEqual(start, -1, `no existe el fetcher ${name}`);
  const next = src.indexOf("\n  },\n", start);
  return src.slice(start, next === -1 ? undefined : next);
}

test("#5 las sumas se hacen en la base de datos, sin traer filas", () => {
  assert.match(fetcher("pipelineValue"), /deal\.aggregate\(/);
  assert.doesNotMatch(fetcher("pipelineValue"), /findMany/);
  assert.match(fetcher("pipelineByCurrency"), /deal\.groupBy\(/);
  assert.match(fetcher("pipelineByCurrency"), /moneyByCurrency\(/);
  assert.doesNotMatch(fetcher("pipelineByCurrency"), /findMany/);
  const revenue = fetcher("revenueThisMonth");
  assert.match(revenue, /payment\.aggregate\(/);
  assert.match(revenue, /clientPayment\.aggregate\(/);
  assert.doesNotMatch(revenue, /findMany/);
  assert.match(fetcher("pendingPaymentsValue"), /payment\.groupBy\(/);
  assert.doesNotMatch(fetcher("pendingPaymentsValue"), /payment\.findMany/);
  const stages = fetcher("dealsByStage");
  assert.match(stages, /deal\.groupBy\(/);
  assert.doesNotMatch(stages, /include: \{ deals/);
});

test("#5 los agregados conservan los mismos filtros que antes", () => {
  assert.match(fetcher("pipelineValue"), /ACTIVE_DEALS, stage: \{ isWon: false, isLost: false \}/);
  assert.match(fetcher("revenueThisMonth"), /status: "RECIBIDO", receivedAt: \{ gte: startOfMonth \}/);
  assert.match(fetcher("pendingPaymentsValue"), /status: "PENDIENTE"/);
});

test("#5 cada agregado queda acotado a su organización y a los deals no archivados", () => {
  for (const name of ["pipelineValue", "pipelineByCurrency"]) {
    assert.match(fetcher(name), /where: \{ organizationId, \.\.\.ACTIVE_DEALS, stage: \{ isWon: false, isLost: false \} \}/, name);
  }
  const revenue = fetcher("revenueThisMonth");
  assert.equal((revenue.match(/where: \{ organizationId, status: "RECIBIDO"/g) ?? []).length, 2);
  assert.match(fetcher("pendingPaymentsValue"), /where: \{ organizationId, status: "PENDIENTE" \}/);
  const stages = fetcher("dealsByStage");
  assert.match(stages, /where: \{ \.\.\.ACTIVE_DEALS, stage: \{ pipeline: \{ organizationId \} \} \}/);
  assert.match(stages, /prisma\.stage\.findMany\(\{ where: \{ pipeline: \{ organizationId \} \}, orderBy: \{ order: "asc" \} \}\)/);
  // Una etapa sin deals sale con 0 deals y sin importes (no desaparece).
  assert.match(stages, /count: byStage\.get\(s\.id\)\?\.count \?\? 0,\s*\n\s*value: byStage\.get\(s\.id\)\?\.value \?\? \{\}/);
});

test("#10 las consultas repetidas se comparten dentro de una carga con React.cache", () => {
  assert.match(src, /import \{ cache \} from "react"/);
  assert.match(src, /const organizationTimeZone = cache\(/);
  assert.match(src, /const getActiveClientsWithCurrentPayment = cache\(/);
});

test("#9 Google Calendar tiene tiempo límite y el widget distingue «no respondió» de «sin eventos»", () => {
  assert.match(fetcher("googleCalendar"), /GOOGLE_EVENTS_TIMEOUT_MS/);
  assert.match(src, /unavailable\?: boolean/);
    assert.match(widgets, /cal\?\.unavailable/);
});

test("F8 el widget de agenda excluye las piezas de contenido antes de recortar a 6", () => {
  const body = fetcher("googleCalendar").replace(/\/\/.*$/gm, "");
  assert.match(body, /contentItem\s*\.findMany\(/);
  assert.match(body, /where:\s*\{\s*organizationId,\s*googleEventId:\s*\{\s*in:/, "solo piezas de esta organización, por googleEventId");
  assert.match(body, /\.catch\(\(\) => \[\]\)/, "un fallo de la consulta no tumba Inicio");
  assert.match(body, /withoutKnownEvents\(/);
  assert.ok(body.indexOf("withoutKnownEvents(") < body.indexOf(".slice(0, 6)"), "primero excluir, luego recortar");
});

test("F8 la tarjeta se titula «Agenda de Google» (F2: no es «Próximas citas», que cuenta citas del CRM)", () => {
  const code = widgets.replace(/\/\/.*$/gm, "");
  assert.match(code, /<WidgetCard icon=\{\w+\} title="Agenda de Google" href="\/appointments">/);
  assert.doesNotMatch(code, /title="Google Calendar: próximos eventos"/);
});
