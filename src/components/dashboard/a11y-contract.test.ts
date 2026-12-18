import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Contrato de accesibilidad del Lote A (audit de Inicio). Los componentes importan UI que el runner de node no
// resuelve, así que se verifica sobre el texto fuente; el comportamiento real se comprueba con teclado en el navegador.
const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const picker = read("./WidgetPicker.tsx");
const grid = read("./DashboardGrid.tsx");
const shell = read("../DashboardShell.tsx");
const customizer = read("./DashboardCustomizer.tsx");

test("#1 el panel «Agregar al dashboard» es un diálogo modal con foco y Escape", () => {
  assert.match(picker, /useDialog\(dialogRef, true, onClose\)/);
  // El ref va en el mismo elemento que role="dialog" y aria-modal.
  assert.match(picker, /<div\s+ref=\{dialogRef\}\s+role="dialog"\s+aria-modal="true"/);
  assert.match(picker, /aria-labelledby="widget-picker-title"/);
  assert.match(picker, /id="widget-picker-title"/);
});

test("#1 el botón que abre el panel sigue montado con el panel abierto, para que el foco pueda volver a él", () => {
  assert.doesNotMatch(customizer, /editMode && !pickerOpen/);
  assert.match(customizer, /setPickerOpen\(true\)/);
  assert.match(customizer, /Agregar widgets o pestañas/);
});

test("#2 las vistas previas son inert en el modo edición y en el picker", () => {
  assert.match(grid, /<div[^>]*\binert\b[^>]*>\s*\{w\.render\(data\)\}/);
  assert.match(picker, /<div[^>]*\binert\b[^>]*>\s*\{w\.render\(merged\)\}/);
});

test("#3 el arrastre usa instrucciones y anuncios propios en español", () => {
  assert.match(grid, /dragHandleUsageInstructions=\{DRAG_INSTRUCTIONS\}/);
  assert.match(grid, /onDragStart=/);
  assert.match(grid, /onDragUpdate=/);
  assert.match(grid, /announce\(/);
});

test("#4 el marco tiene un enlace «Saltar al contenido» con destino", () => {
  assert.match(shell, /href="#contenido-principal"/);
  assert.match(shell, /Saltar al contenido/);
  assert.match(shell, /id="contenido-principal" tabIndex=\{-1\}/);
  // Primera parada de Tab: el enlace va antes que la barra lateral.
  assert.ok(shell.indexOf("#contenido-principal") < shell.indexOf("<Sidebar />"), "el enlace debe ir antes de <Sidebar />");
});
