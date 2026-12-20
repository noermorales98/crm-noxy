import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Contratos de la crítica del detalle de cita (2026-12-20, 23/40): leen el fuente sin comentarios.
const code = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const page = code("../../app/appointments/[id]/page.tsx");
const suggestions = code("./AppointmentSuggestions.tsx");
const meeting = code("./AppointmentMeetingPanel.tsx");
const pills = code("./appointments/AppointmentInfoPills.tsx");
const navbar = code("./appointments/AppointmentNavbar.tsx");
const css = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8");
const compact = css.slice(css.indexOf(".kb-compact .kb-prose {"), css.indexOf("/* Per-theme accents */"));

test("F1: las sugerencias tienen título con recuento y, en móvil, un salto desde arriba", () => {
  assert.match(suggestions, /id="suggestions-title"/);
  assert.match(suggestions, /por revisar/);
  assert.match(suggestions, /onPendingCount\?\.\(pending\.length\)/);
  assert.match(page, /onPendingCount=\{setSuggestionCount\}/);
  assert.match(page, /href="#suggestions"[\s\S]*?lg:hidden/);
  assert.match(page, /<aside id="suggestions"/);
});

test("F3: enlaces de las pastillas y botones de la barra llegan a 44 px en móvil", () => {
  assert.match(pills, /before:-inset-y-1\.5/, "32 px + 6 + 6 = 44 px de área de toque");
  assert.match(pills, /h-8 [^"]*lg:h-6/);
  assert.match(pills, /gap-y-3/, "las áreas ampliadas no se pisan entre filas");
  assert.match(navbar, /const TOOL =\s*"crm-press inline-flex h-11 min-w-11 shrink-0 lg:h-8 lg:min-h-0! lg:min-w-0!/);
});

test("F4/F27: las notas usan los colores del tema del CRM, no la paleta fija de /kb", () => {
  for (const v of ["--kb-text: var(--color-text-primary) !important", "--kb-link: var(--color-action-ink) !important", "--kb-code-text: var(--color-text-primary) !important"]) {
    assert.ok(compact.includes(v), v);
  }
  assert.doesNotMatch(page, /p-4 text-sm text-text-secondary/, "la descripción ya no pide un color que KbMarkdown pisaba");
});

test("F6/F7: secciones de la nota tan grandes como el texto y medida de 70ch", () => {
  assert.match(compact, /max-width: 70ch/);
  const h3 = compact.slice(compact.indexOf(".kb-compact .kb-prose h3"));
  assert.match(h3, /font-size: 0\.9375rem;[\s\S]*?font-weight: 600;/);
  assert.match(meeting, /<h2 className="text-lg font-semibold/);
});

test("F9/F13/F15/F16: sugerencias por tipo, sin primarios repetidos, «Entendido» y enlace a lo creado", () => {
  assert.doesNotMatch(suggestions, /primaryBtn|bg-action-primary/);
  assert.match(suggestions, /groupByKind\(pending\)/);
  assert.match(suggestions, /SUGGESTION: "Entendido"/);
  assert.doesNotMatch(suggestions, /<Chip tone=\{TYPE_TONE/);
  assert.match(suggestions, /resultHref\(s\.resultType, s\.resultId\)/);
});

test("F17/F2: fechas legibles y aviso cuando ya pasaron", () => {
  assert.match(suggestions, /formatDueDate\(/);
  assert.match(suggestions, /Vencía el/);
  assert.match(suggestions, /info\.overdue \? "font-medium text-danger"/);
});

test("F18: notas y sugerencias se pueden reintentar tras un error", () => {
  assert.match(meeting, /No se pudieron cargar las notas de la reunión\.[\s\S]{0,200}Reintentar/);
  assert.match(suggestions, /No se pudieron cargar las sugerencias\.[\s\S]{0,200}Reintentar/);
});

test("F20/F23: espacio para el asistente flotante y meta de la nota corta", () => {
  assert.match(suggestions, /space-y-3 p-4 pb-24/);
  assert.match(meeting, /noteTime\(note\.startedAt, appointmentStart\)/);
  assert.match(meeting, /<span className="sm:hidden">Abrir<\/span>/);
});

test("F5: «Unirse» si el lugar es un enlace y vacío propio para una cita que aún no termina", () => {
  assert.match(pills, /meetingLink\(details\.location\)/);
  assert.match(pills, /canJoin \? `Unirse · \$\{linkHost/);
  assert.match(page, /appointment\.status === "CONFIRMED" && new Date\(appointment\.endTime\) > now/);
  assert.match(page, /canJoin=\{upcoming\}/);
  assert.match(meeting, /La reunión aún no termina/);
});

test("Revisión: sin acciones que fallan seguro ni textos que mienten", () => {
  assert.match(suggestions, /s\.type === "APPOINTMENT" && info\?\.overdue \?/, "una cita con fecha pasada no ofrece «Agendar cita»");
  assert.match(suggestions, /s\.type === "SUGGESTION" \? "Leída" : "Agregada"/);
  assert.match(suggestions, /return \(\) => onPendingCount\?\.\(0\)/);
  assert.ok(compact.includes("--kb-bg: var(--color-surface-elevated) !important"));
});
