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
  assert.match(header, /absolute inset-x-4 top-full z-50 mt-1 max-h-\[70vh\] sm:left-auto sm:right-0 sm:w-80/);
  assert.match(header, /\$\{container\} relative flex items-center/, "en móvil el menú se ancla a la fila de la cabecera");
  assert.match(header, /export function SuggestStepsMenu/);
  assert.match(suggestions, /hasNotes && state\.items !== null && !state\.loadError && suggestMenu\(state\.items\.length > 0\)/);
  assert.match(page, /hasNotes=\{upcoming \? \(notesInfo\?\.count \?\? 0\) > 0 : hasNotes\}/, "una cita futura con nota de preparación también puede sugerir pasos");
  assert.match(code("./ai/AiFloatingBubble.tsx"), /const docked = \/\^\\\/appointments\\\/\[\^\/\]\+\$\/\.test/, "en el detalle de cita la burbuja no tapa la columna de pasos");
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
  assert.match(suggestions, /if \(!\(await send\(task, "accept", true, \{ dueToday: Boolean\(when\(task, today\)\?\.overdue\) \}\)\)\) break;/, "se detiene en el primer error");
  assert.match(suggestions, /group\.type === "TASK" && tasks\.length > 1/);
  assert.match(suggestions, /`Agregar las \$\{tasks\.length\} tareas`/);
});

test("Revisión: el error no se lee como «vacío» y otra cita empieza limpia", () => {
  assert.match(meeting, /onNotesCount\?\.\(notes && !loadError \? \{ count: notes\.length/, "un error no se lee como «sin notas»");
  assert.match(suggestions, /setFailure\(null\);\s*setWatching\(false\);\s*void load\(\);/);
});

test("F3: objetivos de 44 px en móvil en la cabecera, los datos y los pasos", () => {
  assert.match(header, /const PRIMARY = buttonClass\(\{ variant: "primary" \}\)/, "la gramática única de botón da 44 px en móvil");
  assert.match(card, /"inline-flex min-h-11 -my-3 /);
  assert.match(suggestions, /const addBtn = buttonClass\(\{ variant: "outline", size: "xs" \}\)/);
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

test("F20/F23: espacio para el asistente flotante en móvil y meta de la nota corta, con la fuente como enlace", () => {
  assert.match(page, /pb-24/);
  assert.match(meeting, /noteTime\(note\.startedAt, appointmentStart\)/);
  assert.match(meeting, /<SourceLabel source=\{note\.source\} href=\{safeHref\(note\.url\)\} \/>/);
});

// Crítica del 2026-12-21 (25/40) contra la referencia de tres columnas.
test("Crítica 3 col: en escritorio los botones de la cita miden lo que dice su diseño (solo en esta página)", () => {
  const frame = readFileSync(new URL("../styles/crm-framed.css", import.meta.url), "utf8");
  assert.match(frame, /@media \(min-width:1024px\) \{\s*\.noxy-product-frame \[data-appt-detail\] :is\(button, input, select, summary, a\[role="button"\]\) \{ min-width: revert-layer; min-height: revert-layer; \}/);
  assert.match(page, /<main data-appt-detail /);
  assert.match(page, /bg-surface-app lg:overflow-hidden/, "fondo de la app detrás de las tarjetas");
});

test("Crítica 3 col: filas de pasos compactas, pie de una línea y descarte que se deshace", () => {
  assert.match(suggestions, /aria-expanded=\{open\}/, "el detalle se abre al pulsar el título");
  assert.doesNotMatch(suggestions, /Para el \$\{/);
  assert.doesNotMatch(suggestions, /<p className="py-1 text-xs text-text-secondary">\{sourceLabel/);
  assert.match(suggestions, /label: "Deshacer", onClick: \(\) => void restoreRef\.current\(s\)/);
  assert.match(suggestions, /Recuperar/);
  assert.match(suggestions, /lg:h-full/);
});

test("Crítica 3 col: chips cortos, encabezados en orden y resultado que se cambia desde los datos", () => {
  assert.match(meeting, /chipLabel\(s\.title\)/);
  assert.match(meeting, /<h2 className="text-balance text-lg font-semibold/);
  assert.doesNotMatch(meeting, /<h4>/);
  assert.match(card, /Cambiar resultado/);
  assert.match(page, /formatToParts/);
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
  assert.match(header, /<div className=\{`\$\{container\} relative flex/, "cabecera y cuerpo comparten bordes");
});

// Crítica del 2026-12-21 (27/40): P1 y P2.
test("Crítica 27/40: enlaces con subrayado visible, índice fijo, deshacer el alta de tareas y menús con teclado", () => {
  assert.match(card, /decoration-\[color-mix\(in_srgb,currentColor_55%,transparent\)\]/, "F1: el subrayado se ve (≥3:1)");
  assert.doesNotMatch(card, /decoration-line/);
  assert.match(meeting, /lg:sticky lg:top-0/, "F3: los chips se quedan arriba al desplazar la nota");
  assert.match(meeting, /aria-label=\{allOpen \? "Cerrar todas las secciones" : "Abrir todas las secciones"\}/, "F2: «Abrir todas» no ocupa una fila propia");
  assert.match(meeting, /aria-current=\{i === current \? "true" : undefined\}/);
  assert.match(suggestions, /send\(s, "unaccept", true\)/, "F6: el alta en bloque se deshace");
  assert.match(suggestions, /label: "Deshacer", onClick: \(\) => void unacceptRef\.current\(created\)/);
  assert.match(code("../../app/api/appointments/[id]/suggestions/[sid]/route.ts"), /action === "unaccept"/);
  assert.match(header, /else if \(e\.key === "End"\)/, "F7: flechas, Inicio y Fin en los menús");
  assert.match(header, /items\(\)\[0\]\?\.focus\(\)/, "F7: el foco entra en el menú al abrirlo");
  assert.match(header, /max-lg:sr-only/, "F12: sin barra lateral el título visible va en la barra superior");
  assert.doesNotMatch(header, /max-sm:sr-only/, "F12: «Preguntar a la IA» conserva su nombre en móvil");
});

// Crítica del 2026-12-21 (29/40): los tres P2.
test("Crítica 29/40: una sola barra en móvil, «Quitar» en tareas agregadas y subrayado de la fuente ≥3:1", () => {
  assert.match(page, /useMobileDetailHeader\(\{ title, backHref: "\/appointments", backLabel: "Citas agendadas" \}\)/, "también mientras carga o si la cita no existe");
  assert.match(header, /lg:size-10/);
  assert.match(header, /max-lg:hidden/, "volver no se repite bajo la barra superior");
  const bar = code("./MobileTopBar.tsx");
  assert.match(bar, /aria-label=\{`Volver a \$\{detail\.backLabel\}`\}/);
  assert.match(bar, /line-clamp-2/);
  assert.match(code("../context/MobileChromeContext.tsx"), /return \(\) => setDetailHeader\(null\)/, "al salir del detalle la barra vuelve a la sección");
  assert.match(suggestions, /s\.status === "ACCEPTED" && s\.type === "TASK" && s\.resultType === "Task" && s\.resultId/);
  assert.match(suggestions, /onClick=\{\(\) => void state\.unaccept\(\[s\]\)\}/);
  assert.match(meeting, /text-text-secondary-strong underline decoration-\[color-mix\(in_srgb,currentColor_75%,transparent\)\]/);
});

test("Crítica 30/40 (P3): estado por botón, sin chevron, origen visible, «Quitar» en rojo, vencidas para hoy, índice medido y enlaces subrayados", () => {
  const suggestions = code("AppointmentSuggestions.tsx");
  const meeting = code("AppointmentMeetingPanel.tsx");
  const page = code("../../app/appointments/[id]/page.tsx");
  // F1: el botón pulsado dice qué hace.
  assert.match(suggestions, /\{accepting \? "Agregando…" : forToday \? "Agregar hoy" : ADD_LABEL\[s\.type\]\}/);
  assert.match(suggestions, /\{dismissing \? "Descartando…" : "Descartar"\}/);
  // F2: sin chevron por paso.
  assert.doesNotMatch(suggestions, /ArrowDown01Icon/);
  // F9: de dónde salen los pasos, a la vista.
  assert.match(suggestions, /sourceLabel \? `De \$\{sourceLabel\}` : "De las notas de la reunión"/);
  // F10: «Quitar» en rojo.
  assert.match(suggestions, /className=\{dangerLinkBtn\} disabled=\{state\.busy !== null\} onClick=\{\(\) => void state\.unaccept\(\[s\]\)\}/);
  // F11: una tarea vencida se agrega con fecha de hoy (cliente y servidor).
  assert.match(suggestions, /state\.decide\(s, "accept", \{ dueToday: forToday \}\)/);
  assert.match(code("../lib/suggestions-service.ts"), /options\.dueToday && suggestion\.type === "TASK" && storedDue && storedDue < today \? \{ \.\.\.stored, dueDate: today \}/);
  assert.match(code("../../app/api/appointments/[id]/suggestions/[sid]/route.ts"), /dueToday: body\?\.dueToday === true/);
  // F3: «Abrir todas» con texto.
  assert.match(meeting, /\{allOpen \? "Cerrar todas" : "Abrir todas"\}/);
  assert.doesNotMatch(meeting, /UnfoldMoreIcon|UnfoldLessIcon/);
  // F5: el salto deja el título justo debajo del índice, mida lo que mida.
  assert.match(meeting, /lg:scroll-mt-\[calc\(var\(--note-index-h,7rem\)\+0\.75rem\)\]/);
  assert.match(meeting, /new ResizeObserver/);
  // F4: botones-enlace subrayados en el detalle.
  assert.match(code("ui/button-class.ts"), /link: "crm-btn-link /);
  // F6: la columna de datos ya no tiene scroll propio.
  assert.doesNotMatch(page, /lg:min-h-0 lg:overflow-y-auto">\s*<AppointmentInfoCard/);
});

test("Carga con esqueletos: la página, la nota y los pasos tienen la forma real mientras cargan", () => {
  const page = code("../../app/appointments/[id]/page.tsx");
  const skeleton = code("appointments/AppointmentDetailSkeleton.tsx");
  assert.match(page, /state === "loading" && <AppointmentHeaderSkeleton container=\{container\} \/>/);
  assert.match(page, /state === "loading" && <AppointmentPageSkeleton container=\{container\} \/>/);
  assert.match(code("AppointmentMeetingPanel.tsx"), /notes === null \? \(\s*<NoteSkeleton \/>/);
  assert.match(code("AppointmentSuggestions.tsx"), /state\.items === null \? \(\s*<StepRowsSkeleton \/>/);
  // Pulso solo si la persona no pidió menos movimiento; anunciado a lectores de pantalla.
  assert.match(skeleton, /motion-safe:animate-pulse/);
  assert.match(skeleton, /role="status" aria-busy="true" aria-live="polite"/);
  // Las tres columnas usan la misma rejilla que la página real.
  assert.match(skeleton, /lg:grid-cols-\[15rem_minmax\(0,1fr\)_20rem\]/);
});
