import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Crítica de Inicio 2026-12-20, F20: un punto de color solo donde dice algo (estado de la fila o de toda la lista).
const src = readFileSync(new URL("./dashboardWidgets.tsx", import.meta.url), "utf8");

/** El bloque de un widget del registro: desde su `id` hasta el siguiente `id`. */
const block = (id: string): string => {
  const start = src.indexOf(`id: "${id}"`);
  if (start < 0) return "";
  const next = src.indexOf('\n    id: "', start + 10);
  return src.slice(start, next < 0 ? undefined : next);
};

test("F20 · ListRow admite filas sin punto", () => {
  assert.match(src, /function ListRow\(\{ dotColor,[^}]*\}: \{ dotColor\?: string;/);
  assert.match(src, /\{dotColor && <div className="w-1\.5 h-1\.5 rounded-full shrink-0" style=\{\{ backgroundColor: dotColor \}\} \/>\}/);
});

test("F20 · los widgets con un color arbitrario ya no pintan punto", () => {
  for (const id of ["latest_leads_widget", "latest_campaigns_widget", "recent_projects_widget", "recent_activity", "google_calendar_events", "open_quotes_list"]) {
    const b = block(id);
    assert.ok(b.length > 0, `existe ${id}`);
    assert.doesNotMatch(b, /dotColor=/, `${id} no debe llevar punto de color fijo`);
  }
});

test("F20 · los puntos que sí dicen algo se conservan", () => {
  // estado de cada pieza, tipo de cita, pagado o no, estado del pedido, y listas de un solo estado (pendiente, vencido, perdido)
  assert.match(src, /dotColor=\{publishStatusColor\(item\.publishStatus\)\}/);
  assert.match(src, /dotColor=\{a\.appointmentType\?\.color \?\? DOT\.neutral\}/);
  assert.match(src, /dotColor=\{c\.isPaid \? DOT\.green : DOT\.amber\}/);
  assert.match(block("pending_tasks_widget"), /dotColor=\{DOT\.orange\}/);
  assert.match(block("followups_overdue_list"), /dotColor=\{DOT\.red\}/);
});
