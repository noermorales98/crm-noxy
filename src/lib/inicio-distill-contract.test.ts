import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Código muerto de Inicio (audit 14/20, P3): nadie en producción lo llamaba; solo sus propios tests.
const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

test("summarizeWork ya no existe (el saludo no cuenta el trabajo: «Hoy» lo hace)", () => {
  assert.doesNotMatch(read("./dashboard-greeting.ts"), /summarizeWork|TaskLike|AppointmentLike/);
});

test("greetingSummary ya no es un dato del panel: ningún widget ni pestaña lo pide", () => {
  const data = read("./dashboardData.ts");
  assert.doesNotMatch(data, /greetingSummary/);
  for (const f of ["./dashboardWidgets.tsx", "./dashboardTabs.tsx", "../components/dashboard/DashboardCustomizer.tsx"]) {
    assert.doesNotMatch(read(f), /greetingSummary/, `${f} lo usaba`);
  }
});

test("mergeWidgets se conserva: reorderInGroup lo usa", () => {
  assert.match(read("./dashboard-layout.ts"), /return mergeWidgets\(stats, others\)/);
});
