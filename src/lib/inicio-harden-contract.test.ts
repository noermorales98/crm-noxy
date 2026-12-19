import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

// Contrato de harden de Inicio (audit 14/20, P2-4, P2-5 y saludo con zona), sobre el código fuente:
// dashboardData.ts importa prisma y los componentes son TSX, que el runner de node no resuelve.
function read(path: string): string {
  const url = new URL(path, import.meta.url);
  assert.ok(existsSync(url), `falta ${path}`);
  return readFileSync(url, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}
const data = read("./dashboardData.ts");
function fetcher(name: string): string {
  const start = data.indexOf(`\n  ${name}: async`);
  assert.notEqual(start, -1, `no existe el fetcher ${name}`);
  const ends = ["\n  }),\n", "\n  },\n"].map((m) => data.indexOf(m, start)).filter((i) => i !== -1);
  return data.slice(start, Math.min(...ends));
}

test("P2-4 «Próximas citas» (lista y cifra) no cuentan las canceladas", () => {
  for (const name of ["upcomingAppointments", "upcomingAppointmentsCount"]) {
    assert.match(fetcher(name), /status:\s*\{\s*not:\s*"CANCELLED"\s*\}/, `${name} cuenta citas canceladas`);
  }
});

test("P2-5 las pestañas se reordenan también con botones izquierda/derecha, con asa propia y textos en español", () => {
  const tabs = read("../components/dashboard/DashboardTabsEdit.tsx");
  assert.match(tabs, /aria-label=\{`Mover pestaña \$\{tab\.label\} a la izquierda`\}/);
  assert.match(tabs, /aria-label=\{`Mover pestaña \$\{tab\.label\} a la derecha`\}/);
  assert.match(tabs, /aria-label=\{`Arrastrar pestaña \$\{tab\.label\}`\}/, "el asa tiene nombre propio");
  assert.match(tabs, /moveId\(/);
  assert.match(tabs, /dragHandleUsageInstructions=\{TAB_DRAG_INSTRUCTIONS\}/, "las instrucciones de la librería vienen en inglés");
  assert.match(tabs, /announce\(/);
  assert.match(tabs, /role="status"/);
  // El asa ya no envuelve al botón de quitar: un botón dentro del asa interactiva era un control anidado.
  const handleAt = tabs.indexOf("{...dragProvided.dragHandleProps}");
  const handleTagEnd = tabs.indexOf(">", handleAt);
  const handleClose = tabs.indexOf("</div>", handleTagEnd);
  assert.doesNotMatch(tabs.slice(handleTagEnd, handleClose), /<button/, "hay un botón dentro del asa");
});

test("el saludo usa la zona de la organización, no una fija", () => {
  const page = read("../../app/page.tsx");
  assert.match(page, /organizationTimeZone\(/);
  assert.match(page, /<DashboardCustomizer[^>]*timeZone=\{/);
  const customizer = read("../components/dashboard/DashboardCustomizer.tsx");
  assert.match(customizer, /timeZone\??: string/);
  assert.match(customizer, /greetingFor\(\{[\s\S]*?timeZone/);
  assert.match(data, /export const organizationTimeZone/);
});

test("el resumen diario no anuncia citas canceladas como próximas", () => {
  const digest = read("./digest.ts");
  const at = digest.indexOf("prisma.appointment.findMany");
  assert.notEqual(at, -1);
  assert.match(digest.slice(at, at + 250), /status:\s*\{\s*not:\s*"CANCELLED"\s*\}/);
});

test("una zona horaria inválida de la organización no rompe Inicio", () => {
  const page = read("../../app/page.tsx");
  assert.match(page, /\.then\(notifyTimeZone\b/);
});
