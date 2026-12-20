import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// dashboardData.ts importa prisma y el widget es TSX: contrato sobre el código fuente.
const data = readFileSync(new URL("./dashboardData.ts", import.meta.url), "utf8");
const widgets = readFileSync(new URL("./dashboardWidgets.tsx", import.meta.url), "utf8");

function fetcherBlock(key: string): string {
  const start = data.indexOf(`  ${key}: async`);
  assert.ok(start >= 0, `${key} existe`);
  const next = data.indexOf("\n  }),\n", start);
  const next2 = data.indexOf("\n  },\n", start);
  const ends = [next, next2].filter((i) => i > 0);
  return data.slice(start, Math.min(...ends) + 8);
}

for (const key of ["contentCalendarsCount", "contentDueTodayCount", "contentPendingMonthCount", "contentUpcoming", "contentInEditing"]) {
  test(`${key} pasa por la puerta de permiso de Contenido`, () => {
    assert.match(fetcherBlock(key), /loadIfContentAllowed\(/);
  });
}

test("week_content muestra el resumen de estado y filas de al menos 44 px en móvil", () => {
  const start = widgets.indexOf('id: "week_content"');
  const block = widgets.slice(start, widgets.indexOf('id: "content_in_editing"'));
  assert.match(block, /summarizeClientWeek\(/);
  assert.match(block, /weekSummaryParts\(/);
  assert.match(block, /text-danger/);
  assert.match(block, /min-h-11/);
  assert.doesNotMatch(block, /DOT\.green/);
});
