import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Contratos de la crítica del detalle de cita (2026-12-20, 23/40): leen el fuente sin comentarios.
const code = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const page = code("../../app/appointments/[id]/page.tsx");
const suggestions = code("./AppointmentSuggestions.tsx");
const meeting = code("./AppointmentMeetingPanel.tsx");
const header = code("./appointments/AppointmentHeader.tsx");
const card = code("./appointments/AppointmentInfoCard.tsx");
const css = readFileSync(new URL("../../app/globals.css", import.meta.url), "utf8");
const compact = css.slice(css.indexOf(".kb-compact .kb-prose {"), css.indexOf("/* Per-theme accents */"));

// Rediseño, revisión 2 (spec cita-detalle-rediseno, 2026-12-20): tres columnas en escritorio — datos · nota · siguientes pasos.
test("Revisión 2: tres columnas en escritorio (datos, nota, siguientes pasos) y una sola en móvil", () => {
  assert.match(page, /lg:grid-cols-\[15rem_minmax\(0,1fr\)_20rem\]/);
  assert.match(page, /<AppointmentInfoCard/);
  assert.match(page, /aria-label="Nota de la reunión"/);
  assert.match(page, /<NextSteps/);
  assert.match(page, /\$\{upcoming \? "order-1" : "order-2"\} lg:order-none/, "en móvil, una cita futura muestra la nota antes que los pasos");
  assert.doesNotMatch(page, /function Phase|const phases =/, "ya no hay riel Antes · Reunión · Después");
});

test("Revisión 2: cabecera fina con «Preguntar a la IA» como acción principal y «Más»; los datos van en su columna", () => {
  assert.equal((header.match(/triggerClass=\{PRIMARY\}/g) ?? []).length, 1);
  assert.match(header, /label="Preguntar a la IA"/);
  assert.match(header, /label="Más acciones"/);
  assert.doesNotMatch(header, /<dl|<Chip /, "los datos y el estado no están en la cabecera");
  assert.doesNotMatch(page, /AppointmentInfoPills|AppointmentNavbar/);
});

test("Revisión 2: los menús no se salen en móvil (anclados a la fila) y «Sugerir pasos» vive en el título de la columna", () => {
  assert.match(header, /<div ref=\{ref\} className="sm:relative">/);
  assert.match(header, /absolute inset-x-0 top-full z-50 mt-1 max-h-\[70vh\] sm:left-auto sm:right-0 sm:w-80/);
  assert.match(header, /export function SuggestStepsMenu/);
  assert.match(suggestions, /hasNotes && state\.items !== null && !state\.loadError && suggestMenu\(state\.items\.length > 0\)/);
  assert.match(page, /hasNotes=\{upcoming \? \(notesInfo\?\.count \?\? 0\) > 0 : hasNotes\}/, "una cita futura con nota de preparación también puede sugerir pasos");
  assert.match(page, /lg:pb-20/, "el asistente flotante no tapa el pie de la columna");
});

test("Revisión 2: la columna de datos lleva etiqueta y valor, el estado como único chip, «¿Cómo terminó?» y la preparación", () => {
  assert.match(card, /<dt className=/);
  assert.equal((card.match(/<Chip /g) ?? []).length, 2, "estado o «Falta registrar resultado», nunca los dos");
  assert.match(card, /needsResult && resultActions\.length > 0/);
  assert.match(card, /Escribir nota de preparación/);
  assert.match(page, /onWritePrep=\{\(\) => requestAppointmentAction\("write"\)\}/);
});

test("Revisión 2: la nota tiene chips que llevan a cada sección y secciones plegables con «N puntos»", () => {
  assert.match(meeting, /outlineNote\(markdown\)/);
  assert.match(meeting, /aria-label="Secciones de la nota"/);
  assert.match(meeting, /aria-expanded=\{isOpen\}/);
  assert.match(meeting, /useState<Set<number>>\(\(\) => new Set\(\[0\]\)\)/, "la primera sección empieza abierta");
  assert.match(meeting, /\{s\.points\} \{s\.points === 1 \? "punto" : "puntos"\}/);
  assert.match(meeting, /behavior: reduce \? "auto" : "smooth"/, "sin animación si se pidió menos movimiento");
  assert.match(meeting, /Leer nota completa/);
});

test("Revisión 2: «Agregar las N tareas» va junto a «Tareas · N» y acepta todas las pendientes, incluidas las vencidas", () => {
  assert.match(suggestions, /const tasks = \(items \?\? \[\]\)\.filter\(\(s\) => s\.status === "PENDING" && s\.type === "TASK"\)/);
  assert.match(suggestions, /if \(!\(await send\(task, "accept", true\)\)\) break;/, "se detiene en el primer error");
  assert.match(suggestions, /group\.type === "TASK" && tasks\.length > 1/);
  assert.match(suggestions, /`Agregar las \$\{tasks\.length\} tareas`/);
});

test("Revisión: el error no se lee como «vacío» y otra cita empieza limpia", () => {
  assert.match(meeting, /onNotesCount\?\.\(notes && !loadError \? \{ count: notes\.length/, "un error no se lee como «sin notas»");
  assert.match(suggestions, /setFailure\(null\);\s*setWatching\(false\);\s*void load\(\);/);
});

test("F3: objetivos de 44 px en móvil en la cabecera, los datos y los pasos", () => {
  assert.match(header, /const PRIMARY = buttonClass\(\{ variant: "primary" \}\)/, "la gramática única de botón da 44 px en móvil");
  assert.match(card, /const LINK = "inline-flex min-h-11 /);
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
  assert.match(suggestions, /groupByKind\(state\.pending\)/);
  assert.match(suggestions, /SUGGESTION: "Entendido"/);
  assert.match(suggestions, /resultHref\(s\.resultType, s\.resultId\)/);
  assert.match(suggestions, /s\.type === "SUGGESTION" \? "Leída" : "Agregada"/);
});

test("F17/F2: fechas legibles y aviso cuando ya pasaron; una cita pasada no se agenda", () => {
  assert.match(suggestions, /formatDueDate\(/);
  assert.match(suggestions, /Vencía el/);
  assert.match(suggestions, /info\.overdue \? "font-medium text-danger"/);
  assert.match(suggestions, /const blocked = s\.type === "APPOINTMENT" && Boolean\(info\?\.overdue\)/);
  assert.match(suggestions, /\{!blocked && \(/, "sin «Agendar» si la fecha ya pasó");
  assert.match(suggestions, /Descártala o agéndala a mano\./);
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
  assert.match(card, /upcoming \? `Unirse · \$\{linkHost\(link\)\}`/);
  assert.match(page, /appointment\.status === "CONFIRMED" && new Date\(appointment\.endTime\) > now/);
  assert.match(page, /upcoming=\{upcoming\}/);
  assert.match(meeting, /La reunión aún no termina/);
});

test("Acabado: nada que vincular antes de la reunión y la fuente de la nota nombrada en los pasos", () => {
  assert.match(meeting, /!upcoming && notes !== null && !loadError && unassigned\.length > 0/);
  assert.match(page, /sourceLabel=\{sourceLabel\}/);
  assert.match(header, /<div className=\{`\$\{container\} flex flex-wrap/, "cabecera y cuerpo comparten bordes");
});
