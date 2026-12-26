import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Contrato del lote «Hoy» (critique F3, F2). Los componentes importan UI que node no resuelve: se lee el texto fuente.
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const read = (p: string) => strip(readFileSync(new URL(p, import.meta.url), "utf8"));
const strip_ = read("./TodayStrip.tsx");
const widgets = read("../../lib/dashboardWidgets.tsx");
const data = read("../../lib/today-data.ts");

test("F3 las filas sin «Marcar hecho» muestran su acción como enlace con aspecto de botón", () => {
  assert.match(strip_, /row\.actionLabel/, "TodayStrip no usa la etiqueta de acción");
  assert.match(strip_, /<Link[^>]*href=\{row\.href\}[^>]*className=\{buttonClass\(\{ variant: "secondary", size: "sm" \}\)/, "la acción no es un enlace con buttonClass");
  assert.match(strip_, /aria-label=\{`\$\{row\.actionLabel\}: \$\{row\.title\}`\}/, "el enlace no nombra a qué fila pertenece");
});

test("F3 la carga de «Hoy» consulta Google Calendar con tiempo límite y sin repetir lo que ya es otra cosa", () => {
  const g = data.slice(data.indexOf("async googleEvents(a)"), data.indexOf("async nextAppointment(a)"));
  assert.match(g, /GOOGLE_EVENTS_TIMEOUT_MS/, "Google sin tiempo límite puede colgar Inicio");
  assert.match(g, /contentItem\s*\.findMany\(/);
  assert.match(g, /appointment\s*\.findMany\(/);
  assert.match(g, /organizationId:\s*a\.organizationId/, "las consultas no acotan por organización");
  assert.match(g, /todayCalendarEvents\(/);
});

test("F2 la tarjeta de Google Calendar se titula «Agenda de Google» para no chocar con «Próximas citas»", () => {
  assert.match(widgets, /<WidgetCard icon=\{\w+\} title="Agenda de Google" href="\/appointments">/);
  assert.doesNotMatch(widgets, /title="Agenda" /);
});
