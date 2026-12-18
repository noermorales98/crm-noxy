import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Registro de cifras de la franja de Inicio (T008). Se verifica sobre el código fuente porque
// dashboardWidgets.tsx importa componentes de UI que el runner de node no resuelve.
const source = readFileSync(new URL("./dashboardWidgets.tsx", import.meta.url), "utf8");

const EXPECTED_STATS = [
  "appointments_upcoming", "campaigns_active", "client_mrr", "client_payments_pending", "closing_rate",
  "companies_total", "contacts_new", "contacts_total", "content_calendars_active", "content_due_today",
  "content_pending_month", "followups_overdue", "open_quotes", "payments_pending", "pipeline_value",
  "projects_active", "quotes_unlinked_paid", "revenue_month", "sales_lost_month", "sales_won_month",
  "tasks_pending", "vault_clients",
];
const ALERT_WIDGETS = ["followups_overdue", "client_payments_pending", "quotes_unlinked_paid"];

/** Un bloque por widget: desde su `id:` hasta el siguiente `id:` de primer nivel. */
function blocks(): Map<string, string> {
  const parts = source.split(/\n  \{\n    id: "/).slice(1);
  return new Map(parts.map((p) => [p.slice(0, p.indexOf('"')), p]));
}

const statBlocks = () => [...blocks()].filter(([, b]) => /\n    kind: "stat",/.test(b));

test("los widgets kind:\"stat\" son exactamente los 22 esperados", () => {
  assert.deepEqual(statBlocks().map(([id]) => id).sort(), [...EXPECTED_STATS].sort());
});

test("cada widget stat declara stat:", () => {
  for (const [id, b] of statBlocks()) assert.match(b, /\n    stat: /, `${id} sin stat:`);
});

test("los 3 widgets de alerta propagan flag y alert en su stat()", () => {
  const all = blocks();
  for (const id of ALERT_WIDGETS) {
    const b = all.get(id) ?? "";
    const body = b.slice(b.indexOf("\n    stat: "), b.indexOf("\n    render: "));
    assert.match(body, /flag/, `${id}: stat() sin flag`);
    assert.match(body, /alert/, `${id}: stat() sin alert`);
  }
});
