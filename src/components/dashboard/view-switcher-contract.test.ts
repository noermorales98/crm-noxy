import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Contrato del selector de vistas de Inicio (T006). Los componentes importan UI que el runner de node no resuelve:
// se verifica sobre el fuente sin comentarios.
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const read = (p: string) => strip(readFileSync(new URL(p, import.meta.url), "utf8"));
const switcher = read("./DashboardViewSwitcher.tsx");
const dialog = read("./NewViewDialog.tsx");
const both = switcher + dialog;

test("la fila del selector se desplaza dentro de sí misma y el nombre no se parte", () => {
  assert.match(switcher, /overflow-x-auto/);
  assert.match(switcher, /whitespace-nowrap/);
  assert.match(switcher, /aria-pressed=\{/);
});

/** El botón de cada vista, desde su `key` hasta su `</button>`. */
const viewButton = (() => {
  const m = switcher.match(/key=\{viewKey\(view\)\}[\s\S]*?<\/button>/);
  assert.ok(m, "existe el botón de cada vista con key={viewKey(view)}");
  return m[0];
})();

test("cada botón del selector mide 44 px de alto, no parte el nombre y marca la vista abierta", () => {
  assert.match(viewButton, /min-h-11/);
  assert.match(viewButton, /whitespace-nowrap/);
  assert.match(viewButton, /aria-pressed=\{selected\}/);
  assert.match(viewButton, /onClick=\{\(\) => onSelect\(view\.id\)\}/);
  assert.doesNotMatch(switcher, /key=\{view\.id\}/);
});

/** El diálogo de confirmación de una acción, desde su condición hasta el cierre `/>`. */
const dialogBlock = (kind: string): string => {
  const m = switcher.match(new RegExp(`confirm\\?\\.kind === "${kind}" && \\([\\s\\S]*?\\/>`));
  assert.ok(m, `existe el diálogo de ${kind}`);
  return m[0];
};

test("el onConfirm de cada diálogo llama a su propio callback", () => {
  const del = dialogBlock("delete");
  assert.match(del, /onConfirm=\{\(\) => onDelete\(confirm\.view\.id\)\}/);
  assert.doesNotMatch(del, /onRestore|onRename/);
  const res = dialogBlock("restore");
  assert.match(res, /onConfirm=\{\(\) => onRestore\(confirm\.view\.id\)\}/);
  assert.doesNotMatch(res, /onDelete|onRename/);
  const ren = dialogBlock("rename");
  assert.match(ren, /onSubmit=\{\(name\) => onRename\(confirm\.view\.id, name\)\}/);
  assert.doesNotMatch(ren, /onDelete|onRestore/);
});

test("el diálogo de nueva vista arma el cuerpo y el aviso de máximo con las funciones puras", () => {
  // El cuerpo sale siempre de la función pura; con «copia» (F10) lleva `copyOf` y `from: "empty"`.
  assert.match(dialog, /buildCreatePayload\(\{ name: checked\.name, from: "empty", copyOf: active\.id \}\)/);
  assert.match(dialog, /buildCreatePayload\(\{ name: checked\.name, from: from === "copy" \? "empty" : from \}\)/);
  assert.match(dialog, /\{maxViewsMessage\(\)\}/);
  assert.match(dialog, /NAME_MAX_LENGTH/);
  assert.doesNotMatch(both, /const NAME_MAX_LENGTH/);
  assert.match(dialog, /import \{[^}]*NAME_MAX_LENGTH[^}]*\} from "@\/src\/lib\/dashboard-views"/);
});

test("el nombre de la vista nunca se trunca ni se inyecta como HTML", () => {
  assert.doesNotMatch(switcher, /truncate|line-clamp/);
  assert.doesNotMatch(both, /dangerouslySetInnerHTML/);
});

test("el menú ⋯ usa las acciones puras: restaurar solo con preset y borrar solo si canDeleteView", () => {
  assert.match(switcher, /<ActionMenu/);
  assert.match(switcher, /viewMenuActions\(active, views\.length\)/);
  const lib = readFileSync(new URL("../../lib/view-menu-actions.ts", import.meta.url), "utf8");
  assert.match(lib, /view\.preset !== null/);
  assert.match(lib, /canDeleteView\(count\)/);
  assert.match(switcher, /tone: "danger"/);
});

test("borrar y restaurar piden confirmación antes de llamar al callback", () => {
  assert.match(switcher, /¿Borrar la vista «/);
  // El aviso de borrar lo arma `deleteViewMessage` (F31) y siempre dice que no se puede deshacer.
  assert.match(switcher, /deleteViewMessage\(confirm\.view,/);
  assert.match(readFileSync(new URL("../../lib/dashboard-view-delete.ts", import.meta.url), "utf8"), /Esta acción no se puede deshacer\./);
  assert.match(switcher, /Se perderán los cambios de esta vista/);
  assert.match(switcher, /Cancelar/);
  // el menú solo abre la confirmación; el callback se llama al confirmar.
  assert.match(switcher, /setConfirm\(\{ kind: "delete"/);
  assert.match(switcher, /setConfirm\(\{ kind: "restore"/);
});

test("los diálogos son modales con foco gestionado y la capa común", () => {
  // NewViewDialog y el marco compartido de renombrar/confirmar; useDialog va en cada uno de los tres diálogos.
  assert.equal((both.match(/role="dialog"/g) ?? []).length >= 2, true);
  assert.equal((both.match(/aria-modal="true"/g) ?? []).length >= 2, true);
  assert.equal((both.match(/aria-labelledby=\{titleId\}/g) ?? []).length >= 2, true);
  assert.equal((both.match(/useDialog\(/g) ?? []).length >= 3, true);
  assert.match(both, /dialogLayerClass/);
});

test("los avisos se anuncian con role=alert o role=status", () => {
  assert.match(dialog, /role="alert"/);
  assert.match(switcher, /role="alert"|role="status"/);
});

test("la validación y los límites vienen de dashboard-views, sin números fijos", () => {
  assert.match(dialog, /validateViewName\(/);
  assert.match(dialog, /nameErrorMessage\(/);
  assert.match(dialog, /canCreateView\(/);
  assert.match(dialog, /maxViewsMessage\(\)/);
  assert.doesNotMatch(dialog, /Llegaste al máximo/);
  assert.match(dialog, /from "@\/src\/lib\/dashboard-views"/);
  assert.match(switcher, /validateViewName\(/);
  assert.match(dialog, /maxLength=\{NAME_MAX_LENGTH\}/);
  assert.match(switcher, /maxLength=\{NAME_MAX_LENGTH\}/);
  assert.doesNotMatch(dialog, /máximo de 8|\b8 vistas/);
});

test("los cuatro puntos de partida salen de presetName y «Vacía»", () => {
  assert.match(dialog, /presetName\(/);
  for (const key of ["mi-dia", "ventas", "contenido"]) assert.match(dialog, new RegExp(`"${key}"`));
  assert.match(dialog, /"empty"/);
  assert.match(dialog, /Vacía/);
});

test("el mensaje del servidor se muestra y el diálogo no se cierra con error", () => {
  assert.match(dialog, /"error" in result/);
  assert.match(switcher, /"error" in result/);
});

test("sin any", () => {
  assert.doesNotMatch(both, /:\s*any\b|\bas any\b|<any>/);
});

// F2 (crítica de Inicio): a 390 px el contenedor útil mide 358 px (390 − 2×16). Las tres píldoras de partida suman
// 293 px; «Nueva vista» con texto (116) y el menú ⋯ (44), con sus huecos de 8, dejaban a la fila ~177 px y
// «Contenido» quedaba tapada por la máscara. Con solo el icono «+» (44) la cuenta sigue sin caber en una línea:
// 293 + 8 + 44 + 8 + 44 = 397 > 358. Por eso, por debajo de `sm` la fila de píldoras ocupa su propia línea
// (293 ≤ 358, y con 8 vistas se desplaza con máscara) y «+» y ⋯ pasan debajo, a la derecha; desde `sm`, todo en una línea.
/** El botón «Nueva vista», desde su ref hasta su `</button>`. */
const newButton = (() => {
  const m = switcher.match(/ref=\{newButtonRef\}[\s\S]*?<\/button>/);
  assert.ok(m, "existe el botón de nueva vista");
  return m[0];
})();

test("«Nueva vista» es un botón de solo icono de 44×44 por debajo de sm y con texto desde sm", () => {
  assert.match(newButton, /aria-label="Nueva vista"/);
  assert.match(newButton, /title="Nueva vista"/);
  assert.match(newButton, /max-sm:w-11/);
  assert.match(newButton, /max-sm:px-0/);
  assert.match(newButton, /<span className="max-sm:sr-only">Nueva vista<\/span>/);
  assert.match(newButton, /Add01Icon/);
  assert.match(switcher, /buttonClass\(\{ variant: "secondary", size: "sm"/); // mantiene min-h-11 (44 px) del botón común
});

test("por debajo de sm la fila de píldoras ocupa su línea entera y no cede ancho a los botones", () => {
  assert.match(switcher, /className="flex w-full flex-wrap items-center gap-2 sm:flex-nowrap"/);
  assert.match(switcher, /role="group"[\s\S]*?className="[^"]*\bw-full\b[^"]*\bsm:w-auto\b[^"]*\bsm:flex-1\b/);
  // «+» va solo en un grupo a la derecha; el ⋯ viaja con la vista activa (F7)
  assert.match(switcher, /className="ml-auto flex shrink-0 items-center gap-2"/);
});

test("si la fila desborda sigue la máscara y la vista elegida se acerca a la vista", () => {
  assert.match(switcher, /overflow-x-auto/);
  assert.match(switcher, /mask-image:linear-gradient/);
  assert.match(switcher, /querySelector<HTMLElement>\('\[aria-pressed="true"\]'\)/);
  assert.match(switcher, /row\.scrollTo\(/);
});

// Crítica de Inicio 2026-12-20: F6 (selección con 3:1), F7 (⋯ pegado a la vista que afecta) y F8 (texto cortado).
const actionMenu = read("../ui/ActionMenu.tsx");

test("F6 · la píldora seleccionada se distingue por un anillo con la tinta activa del tema, sin mover nada", () => {
  assert.match(viewButton, /selected\s*\?\s*"[^"]*ring-1[^"]*ring-inset[^"]*ring-\[var\(--nav-active-ink\)\]/);
  assert.match(viewButton, /selected\s*\?\s*"[^"]*border-\[var\(--nav-active-ink\)\]/);
});

/** El contenedor de cada vista: la píldora y, solo en la activa, su menú. */
const viewCell = (): string => switcher.match(/<div[^>]*key=\{viewKey\(view\)\}[\s\S]*?<\/button>[\s\S]*?<\/div>/)?.[0] ?? "";

test("F7 · el ⋯ va dentro de la celda de la vista activa y no suelto a la derecha", () => {
  assert.ok(viewCell(), "cada vista va en un contenedor con key={viewKey(view)}");
  assert.match(viewCell(), /selected && \(/);
  assert.match(viewCell(), /<ActionMenu/);
  assert.equal((switcher.match(/<ActionMenu/g) ?? []).length, 1);
  const rightGroup = switcher.match(/className="ml-auto flex shrink-0 items-center gap-2"[\s\S]*?<\/button>\s*<\/div>/);
  assert.ok(rightGroup, "existe el grupo de la derecha con «Nueva vista»");
  assert.doesNotMatch(rightGroup[0], /ActionMenu/);
});

test("F7 · el menú abre con el nombre de la vista como encabezado", () => {
  assert.match(switcher, /header=\{`Vista «\$\{active\.name\}»`\}/);
  assert.match(actionMenu, /header\?: string/);
  assert.match(actionMenu, /role="presentation"/);
});

test("F8 · el menú de vistas es más ancho y el ActionMenu admite su propio ancho", () => {
  assert.match(switcher, /menuClassName="w-60"/);
  assert.match(actionMenu, /menuClassName\?: string/);
  assert.match(actionMenu, /menuClassName \?\? "w-52"/);
  assert.doesNotMatch(actionMenu, /"crm-floating-menu w-52 /);
});


test("F7 · si el disparador queda cerca del borde izquierdo, el menú en portal se ancla a la izquierda y no se sale de la pantalla", () => {
  assert.match(actionMenu, /useLayoutEffect/);
  assert.match(actionMenu, /getBoundingClientRect\(\)\.left\s*>=\s*8\) return/);
  assert.match(actionMenu, /style\.left = "8px"/);
});

// Crítica de Inicio 2026-12-20: F10 (opciones con descripción) y F11 (error junto al campo).
test("F10 · cada punto de partida dice qué trae", () => {
  assert.equal((dialog.match(/hint: "/g) ?? []).length, 4);
  assert.match(dialog, /\{option\.hint\}/);
});

test("F11 · el error va pegado bajo el campo de nombre, con borde de peligro, en crear y en renombrar", () => {
  for (const [nombre, fuente] of [["NewViewDialog", dialog], ["RenameDialog", switcher]] as const) {
    assert.match(fuente, /aria-invalid:border-danger/, `${nombre}: el campo inválido se marca con borde de peligro`);
    const error = fuente.indexOf("<p id={errorId}");
    const contador = fuente.indexOf("{name.length}/{NAME_MAX_LENGTH}");
    assert.ok(error > 0 && contador > 0, `${nombre}: existen el error y el contador`);
    assert.ok(error < contador, `${nombre}: el error va antes que el contador, en la misma fila bajo el campo`);
  }
  assert.doesNotMatch(dialog, /<\/fieldset>\s*<p id=\{errorId\}/, "el error ya no va tras el punto de partida");
});

test("F9 · el radio del punto de partida no hereda los 44 px mínimos; la tarjeta entera sigue siendo el objetivo táctil", () => {
  const radio = dialog.match(/<input\s+type="radio"[\s\S]*?\/>/)?.[0] ?? "";
  assert.match(radio, /min-h-0!/);
  assert.match(radio, /min-w-0!/);
  assert.match(dialog, /<label[\s\S]*?min-h-11[\s\S]*?type="radio"/);
});

test("F11 · el borde de peligro gana a la regla del tema (importante)", () => {
  assert.match(dialog, /aria-invalid:border-danger!/);
  assert.match(switcher, /aria-invalid:border-danger!/);
});
