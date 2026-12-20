import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// F10 de la crítica de Inicio: «Copia de la vista actual» como quinta opción del diálogo de nueva vista.
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const read = (p: string) => strip(readFileSync(new URL(p, import.meta.url), "utf8"));
const dialog = read("./NewViewDialog.tsx");
const switcher = read("./ViewActionsMenu.tsx");

test("F10 el diálogo ofrece «Copia de la vista actual» solo si hay una vista activa, y nombra la vista", () => {
  assert.match(dialog, /label: "Copia de la vista actual"/);
  assert.match(dialog, /Los mismos widgets y pestañas de «\$\{active\.name\}»/);
  assert.match(dialog, /active \? \[\.\.\.START_OPTIONS, copyOption\(active\)\] : START_OPTIONS/);
});
test("F10 elegir la copia propone «Copia de X» solo si la persona no ha tecleado su propio nombre", () => {
  assert.match(dialog, /if \(!active \|\| nameTouched\) return;/);
  assert.match(dialog, /if \(value === "copy"\) setName\(copyName\(active\.name\)\)/);
  assert.match(dialog, /setName\(copyName\(active\.name\)\)/);
  assert.match(dialog, /setNameTouched\(event\.target\.value !== ""\)/);
});
test("F10 el menú de Personalizar pasa la vista activa al diálogo", () => {
  assert.match(switcher, /<NewViewDialog open=\{creating\} views=\{views\} active=\{active\}/);
});

test("F10 el nombre propuesto se retira si se cambia de opción y borrar el campo vuelve a permitir la propuesta", () => {
  assert.match(dialog, /else if \(name === copyName\(active\.name\)\) setName\(""\)/);
  assert.match(dialog, /setNameTouched\(event\.target\.value !== ""\)/);
});
test("F10 copiar con un guardado fallido pendiente da error en vez de copiar un diseño distinto al visto", () => {
  const customizer = read("./DashboardCustomizer.tsx");
  assert.match(customizer, /input\.copyOf && failedRef\.current/);
  assert.match(customizer, /handleCreateView\(input: \{ name: string; from: StartFrom; copyOf\?: string \}\)/);
});
