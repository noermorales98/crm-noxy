import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Contrato de accesibilidad del Lote A (audit de Inicio). Los componentes importan UI que el runner de node no
// resuelve, así que se verifica sobre el texto fuente; el comportamiento real se comprueba con teclado en el navegador.
const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const picker = read("./WidgetPicker.tsx");
// La cuadrícula son dos módulos: la vista y la edición (esta última se carga solo al editar).
const grid = read("./DashboardGrid.tsx") + read("./DashboardGridEdit.tsx");
const shell = read("../DashboardShell.tsx");
const customizer = read("./DashboardCustomizer.tsx");
const tabsTable = read("../DashboardWidgets.tsx");
const block = read("../ui/Block.tsx");
const widgetCard = read("./WidgetCard.tsx");
const widgetsLib = read("../../lib/dashboardWidgets.tsx");
const tabsLib = read("../../lib/dashboardTabs.tsx");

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

test("#14 las pestañas de la tabla siguen el patrón de pestañas: tablist, tab, tabpanel y teclado", () => {
  assert.match(tabsTable, /role="tablist"/);
  assert.match(tabsTable, /role="tab"/);
  assert.match(tabsTable, /aria-selected=\{activeTabData\.id === tab\.id\}/);
  assert.match(tabsTable, /nextTabIndex\(event\.key, index, tabs\.length\)/);
  // Una sola parada de Tab: solo la pestaña activa es tabulable (condición exacta, no invertida).
  assert.match(tabsTable, /tabIndex=\{activeTabData\.id === tab\.id \? 0 : -1\}/);
  // El foco sigue a la flecha y la tecla de pestañas no se propaga.
  assert.match(tabsTable, /event\.preventDefault\(\);\s*setActiveTab\(tabs\[next\]\.id\);\s*tabRefs\.current\[next\]\?\.focus\(\)/);
});

test("#14 los ids de pestaña y panel se enlazan entre sí y no son globales (useId)", () => {
  assert.match(tabsTable, /useId\(\)/);
  assert.match(tabsTable, /id=\{`\$\{uid\}-tab-\$\{tab\.id\}`\}/);
  assert.match(tabsTable, /aria-controls=\{panelId\}/);
  assert.match(tabsTable, /role="tabpanel" id=\{panelId\} aria-labelledby=\{`\$\{uid\}-tab-\$\{activeTabData\.id\}`\}/);
});

test("#16 «Ver todo» lleva el nombre del widget para lectores de pantalla", () => {
  assert.match(block, /context\?: string/);
  assert.match(block, /sr-only[^>]*>[^<]*\{item\.context\}/);
  assert.match(widgetCard, /context: `de \$\{title\}`/);
  assert.match(tabsTable, /sr-only[^>]*>\s*de \{activeTabData\.label\}/);
});

test("#17 los estados de pago y de campaña no salen como código", () => {
  for (const src of [widgetsLib, tabsLib]) {
    assert.doesNotMatch(src, /subtitle=\{p\.status\}/);
    assert.doesNotMatch(src, /<Badge text=\{p\.status\}/);
    assert.doesNotMatch(src, /subtitle=\{c\.status\}/);
    assert.doesNotMatch(src, /value: c\.status/);
  }
  assert.doesNotMatch(widgetsLib, /a\.status === "CONFIRMED" \? "Confirmada" : a\.status/);
  assert.match(widgetsLib, /appointmentStatusLabel\(/);
  // Un pago cancelado no se pinta como pendiente (naranja).
  assert.match(widgetsLib, /p\.status === "CANCELADO"/);
  assert.match(tabsLib, /p\.status === "CANCELADO"/);
  assert.match(widgetsLib, /paymentStatusLabel\(/);
  assert.match(widgetsLib, /campaignStatusLabel\(/);
  assert.match(tabsLib, /paymentStatusLabel\(/);
});
