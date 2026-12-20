import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Contrato del Lote I (critique de Inicio F9, F10, F18). Los componentes importan UI que node no resuelve: se lee el texto fuente.
const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const cust = strip(read("./DashboardCustomizer.tsx"));
// La cuadrícula son dos módulos: la vista y la edición (esta última se carga solo al editar).
const grid = strip(read("./DashboardGrid.tsx") + read("./DashboardGridEdit.tsx"));

test("F9 el error de guardado sigue visible fuera del modo edición y ofrece reintentar", () => {
  assert.match(cust, /\(editMode \|\| saveStatus === "error"\)/);
  assert.match(cust, /Reintentar/);
  assert.match(cust, /function save\(/);
  assert.match(cust, /onClick=\{\(\) => \{\s+retrySave\(\);/);
});

/** Cuerpo de una función declarada con `function nombre(`: de la llave de apertura a la de cierre al mismo nivel. */
function body(src: string, name: string): string {
  const start = src.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `no existe function ${name}`);
  let i = src.indexOf("{", src.indexOf(")", start));
  const from = i;
  for (let depth = 0; i < src.length; i++) {
    if (src[i] === "{") depth++;
    if (src[i] === "}" && --depth === 0) break;
  }
  return src.slice(from, i + 1);
}

test("F9 el guardado pendiente se envía al desmontar, no se descarta", () => {
  assert.match(cust, /\n\s+keepalive,\n/);
  assert.match(cust, /if \(pendingSave\.current\) void saveRef\.current\(true\);/);
  // commit programa el guardado (scheduleSave lo marca pendiente); save lo desmarca.
  assert.match(body(cust, "commit"), /scheduleSave\(\);/);
  assert.match(body(cust, "scheduleSave"), /pendingSave\.current = true;/);
  assert.match(body(cust, "save"), /pendingSave\.current = false;/);
});

test("F9 un envío viejo no pisa el estado de uno nuevo", () => {
  const send = body(cust, "send");
  assert.match(send, /const seq = \+\+saveSeq\.current;/);
  assert.match(send, /if \(seq !== saveSeq\.current\) return;/);
  assert.match(send, /const isLatest = seq === saveSeq\.current;/);
});

test("F9 la región viva está siempre montada y el foco no cae al cuerpo tras Deshacer o Reintentar", () => {
  assert.match(cust, /<p role="status" aria-live="polite" className="sr-only">/);
  assert.match(cust, /ref=\{statusRef\} tabIndex=\{-1\}/);
  assert.match(body(cust, "undoRemove"), /keepFocus\(\);/);
  assert.match(cust, /retrySave\(\);\s+keepFocus\(\);/);
});

test("F10 cada «Quitar» ofrece Deshacer y repone en su puesto", () => {
  assert.match(body(cust, "handleRemoveWidget"), /offerUndo\(/);
  assert.match(body(cust, "handleRemoveTab"), /offerUndo\(/);
  assert.match(body(cust, "handleRemoveWidget"), /if \(index < 0\) return;/);
  assert.match(body(cust, "handleRemoveTab"), /if \(index < 0\) return;/);
  const undo = body(cust, "undoRemove");
  assert.match(undo, /restoreAt\(widgetsRef\.current, removed\.id, removed\.index\)/);
  assert.match(undo, /restoreAt\(tabsRef\.current, removed\.id, removed\.index\)/);
});

test("F10 al salir de edición el aviso de Deshacer se retira", () => {
  assert.match(body(cust, "handleToggleEditMode"), /setRemoved\(null\)/);
});

test("F10 en edición el contenido deja sitio a los controles", () => {
  assert.match(grid, /<div inert className="[^"]*\bpt-12\b/);
});

test("F18 hay margen inferior para que la burbuja del asistente no tape el final", () => {
  assert.match(cust, /<div className="flex flex-col gap-3 pb-24 lg:gap-5">/);
});
