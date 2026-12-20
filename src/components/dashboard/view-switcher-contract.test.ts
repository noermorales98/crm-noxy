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
  assert.match(dialog, /buildCreatePayload\(\{ name: checked\.name, from \}\)/);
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
  assert.match(switcher, /Esta acción no se puede deshacer\./);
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
