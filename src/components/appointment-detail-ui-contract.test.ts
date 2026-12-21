import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Contratos de la crítica del detalle de cita (2026-12-20, 23/40): leen el fuente sin comentarios.
const code = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const page = code("../../app/appointments/[id]/page.tsx");
const suggestions = code("./AppointmentSuggestions.tsx");
const meeting = code("./AppointmentMeetingPanel.tsx");
const header = code("./appointments/AppointmentHeader.tsx");
const css = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8");
const compact = css.slice(css.indexOf(".kb-compact .kb-prose {"), css.indexOf("/* Per-theme accents */"));

// Rediseño Antes · Reunión · Después (spec cita-detalle-rediseno, aprobada el 2026-12-20).
test("Rediseño: en una cita pasada manda «Después»; en una futura, «Antes»", () => {
  assert.match(page, /const phases = upcoming \? \[before, meeting, afterHasContent \? after : null\] : \[after, meeting, before\]/);
  assert.match(page, /suggestions\.busy === "generate" \|\| suggestions\.watching \|\| Boolean\(suggestions\.failure\)/, "en una cita futura se ve a la IA trabajando o su error");
});

test("Revisión: los menús de la cabecera no se salen en móvil y el error no se lee como «vacío»", () => {
  assert.match(header, /align === "left" \? "left-0 lg:left-auto lg:right-0" : "right-0"/);
  assert.match(header, /align="left"/);
  assert.match(page, /suggestions\.loadError \? "no se pudieron cargar"/);
  assert.match(meeting, /onNotesCount\?\.\(notes && !loadError \? \{ count: notes\.length/, "un error no se lee como «sin notas»");
  assert.match(suggestions, /setFailure\(null\);\s*setWatching\(false\);\s*void load\(\);/, "otra cita empieza limpia");
  assert.match(page, /name="Después"/);
  assert.match(page, /name="Reunión"/);
  assert.match(page, /name="Antes"[^>]*collapsed=\{!upcoming\}/);
  assert.match(page, /pasos por decidir/);
});

test("Rediseño: «¿Cómo terminó?» va dentro de «Después»", () => {
  assert.match(page, /resultPrompt=\{resultPrompt\}/);
  assert.match(suggestions, /\{resultPrompt\}/);
});

test("Rediseño: «Agregar las N tareas» acepta todas las tareas pendientes, incluidas las vencidas", () => {
  assert.match(suggestions, /const tasks = \(items \?\? \[\]\)\.filter\(\(s\) => s\.status === "PENDING" && s\.type === "TASK"\)/);
  assert.match(suggestions, /if \(!\(await send\(task, "accept", true\)\)\) break;/, "se detiene en el primer error");
  assert.match(suggestions, /`Agregar las \$\{tasks\.length\} tareas`/);
});

test("Rediseño: la nota se ve resumida con índice y se abre completa", () => {
  assert.match(meeting, /outlineNote\(markdown\)/);
  assert.match(meeting, /aria-label="Secciones de la nota"/);
  assert.match(meeting, /Leer nota completa/);
});

test("Rediseño: una sola acción principal con texto y «Más» con lo demás, incluida la IA", () => {
  assert.equal((header.match(/triggerClass=\{PRIMARY\}/g) ?? []).length, 1);
  assert.match(header, /<GroupLabel>Preguntar a la IA<\/GroupLabel>/);
  assert.doesNotMatch(header, /<AskAiButton/);
  assert.doesNotMatch(page, /AppointmentInfoPills|AppointmentNavbar/);
});

test("Rediseño: los datos son etiqueta y valor, sin pastillas; el estado es el único chip", () => {
  assert.match(header, /<dt className=/);
  assert.equal((header.match(/<Chip /g) ?? []).length, 2, "estado o «Falta registrar resultado», nunca los dos");
  assert.doesNotMatch(header, /rounded-full/);
});

test("Rediseño: la próxima sesión va a la derecha en escritorio y bajo «Después» en móvil", () => {
  assert.match(page, /<NextSessionCard state=\{suggestions\} headingId="next-session-title-mobile" \/>/);
  assert.match(page, /aria-label="Próxima sesión" className="hidden lg:block"/);
});

test("F3: objetivos de 44 px en móvil en la cabecera y en los pasos", () => {
  assert.match(header, /const PRIMARY = buttonClass\(\{ variant: "primary" \}\)/, "la gramática única de botón da 44 px en móvil");
  assert.match(header, /const LINK = "inline-flex min-h-11 /);
  assert.match(suggestions, /const addBtn = buttonClass\(\{ variant: "secondary", size: "sm" \}\)/);
});

test("F4/F27: las notas usan los colores del tema del CRM, no la paleta fija de /kb", () => {
  for (const v of ["--kb-text: var(--color-text-primary) !important", "--kb-link: var(--color-action-ink) !important", "--kb-code-text: var(--color-text-primary) !important", "--kb-bg: var(--color-surface-elevated) !important"]) {
    assert.ok(compact.includes(v), v);
  }
});

test("F6/F7: secciones de la nota tan grandes como el texto y medida de 70ch", () => {
  assert.match(compact, /max-width: 70ch/);
  const h3 = compact.slice(compact.indexOf(".kb-compact .kb-prose h3"));
  assert.match(h3, /font-size: 0\.9375rem;[\s\S]*?font-weight: 600;/);
});

test("F9/F13/F15/F16: pasos por tipo, sin primarios repetidos, «Entendido» y enlace a lo creado", () => {
  assert.doesNotMatch(suggestions, /primaryBtn|bg-action-primary/);
  assert.match(suggestions, /groupByKind\(rows\)/);
  assert.match(suggestions, /SUGGESTION: "Entendido"/);
  assert.match(suggestions, /resultHref\(s\.resultType, s\.resultId\)/);
  assert.match(suggestions, /s\.type === "SUGGESTION" \? "Leída" : "Agregada"/);
});

test("F17/F2: fechas legibles y aviso cuando ya pasaron; una cita pasada no se agenda", () => {
  assert.match(suggestions, /formatDueDate\(/);
  assert.match(suggestions, /Vencía el/);
  assert.match(suggestions, /info\.overdue \? "font-medium text-danger"/);
  assert.match(suggestions, /\{info\?\.overdue \? \(\s*<span className="text-xs text-text-secondary">Descártala o agéndala a mano\.<\/span>/);
});

test("F18: notas y pasos se pueden reintentar tras un error", () => {
  assert.match(meeting, /No se pudieron cargar las notas de la reunión\.[\s\S]{0,200}Reintentar/);
  assert.match(suggestions, /No se pudieron cargar los pasos sugeridos\.[\s\S]{0,200}Reintentar/);
});

test("F20/F23: espacio para el asistente flotante y meta de la nota corta", () => {
  assert.match(page, /pb-24/);
  assert.match(meeting, /noteTime\(note\.startedAt, appointmentStart\)/);
  assert.match(meeting, /<span className="sm:hidden">Abrir<\/span>/);
});

test("F5: «Unirse» si el lugar es un enlace y vacío propio para una cita que aún no termina", () => {
  assert.match(header, /canJoin \? `Unirse · \$\{linkHost\(link\)\}`/);
  assert.match(page, /appointment\.status === "CONFIRMED" && new Date\(appointment\.endTime\) > now/);
  assert.match(page, /canJoin=\{upcoming\}/);
  assert.match(meeting, /La reunión aún no termina/);
});

test("Acabado: índice de la nota sin pastillas ni cuentas, fuente nombrada y nada que vincular antes de la reunión", () => {
  assert.doesNotMatch(meeting, /s\.points > 0 &&/);
  assert.match(meeting, /!upcoming && notes !== null && !loadError && unassigned\.length > 0/);
  assert.match(page, /sourceLabel=\{sourceLabel\}/);
  assert.match(page, /done=\{!upcoming && \(notesInfo\?\.count \?\? 0\) > 0\}/);
  assert.match(header, /<div className=\{`\$\{container\} flex flex-col/, "cabecera y cuerpo comparten columna");
});
