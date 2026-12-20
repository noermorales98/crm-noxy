import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Crítica de Inicio 2026-12-20, F18, F19, F24, F26, F31 y F33. Los componentes importan UI que node no resuelve: se lee el texto fuente.
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const read = (p: string) => strip(readFileSync(new URL(p, import.meta.url), "utf8"));
const grid = read("./DashboardGrid.tsx");
const gridEdit = read("./DashboardGridEdit.tsx");
const customizer = read("./DashboardCustomizer.tsx");
const switcher = read("./DashboardViewSwitcher.tsx");
const menu = read("./ViewActionsMenu.tsx");
const newView = read("./NewViewDialog.tsx");
const picker = read("./WidgetPicker.tsx");
const table = read("../DashboardWidgets.tsx");
const widgets = read("../../lib/dashboardWidgets.tsx");
const tabs = read("../../lib/dashboardTabs.tsx");

test("F18 la página es «Inicio», sus piezas «widgets» y los números «cifras»: ni «dashboard» ni «KPI» a la vista", () => {
  assert.match(grid, /No hay widgets en tu Inicio/);
  assert.doesNotMatch(grid, /en tu dashboard/);
  assert.match(picker, />Agregar a Inicio</);
  assert.doesNotMatch(picker, /Agregar al dashboard|Agregar al inicio/);
  assert.match(picker, /Agregar a Inicio\s*<\/Button>/);
  assert.match(table, /aria-label="Tablas de Inicio"/);
  assert.doesNotMatch(widgets, /label: "[^"]*\(KPI\)"/);
  assert.match(widgets, /label: "Tareas pendientes \(cifra\)"/);
});

test("F19 los nombres de las pestañas de la tabla van en mayúscula de frase", () => {
  const labels = [...tabs.matchAll(/\n    label: "([^"]+)"/g)].map((m) => m[1]);
  assert.ok(labels.length >= 6, "no se encontraron las pestañas");
  for (const l of labels) assert.doesNotMatch(l, /\s[A-ZÁÉÍÓÚ]/, `«${l}» lleva mayúscula de título`);
});

test("F24 la rejilla de widgets reparte columnas con widgetSpans, en lectura y en edición", () => {
  for (const src of [grid, gridEdit]) {
    assert.match(src, /widgetSpans\(/);
    assert.match(src, /widgetSpanClass\(/);
  }
  assert.match(widgets, /xl:col-span-4/, "clases literales para que Tailwind las vea");
});

test("F26 un widget o pestaña cuya lectura falló dice «No se pudo cargar», no «No hay…» ni un 0", () => {
  assert.match(customizer, /failedKeys/);
  assert.match(customizer, /<DashboardGrid[\s\S]{0,300}failedKeys=\{failedKeys\}/);
  assert.match(customizer, /<DashboardTabsTable[\s\S]{0,300}failedKeys=\{failedKeys\}/);
  for (const src of [grid, table]) {
    assert.match(src, /widgetLoadFailed\(/);
    assert.match(src, /No se pudo cargar/);
  }
});

test("F29 los diálogos de las vistas salen a un portal en body y en móvil pegan sus botones al fondo", () => {
  for (const src of [menu, newView]) {
    assert.match(src, /createPortal\(/);
    assert.match(src, /document\.body/);
  }
  assert.equal((menu.match(/max-sm:mt-auto/g) ?? []).length, 2, "renombrar y confirmar");
  assert.ok((newView.match(/max-sm:mt-auto/g) ?? []).length >= 2, "nueva vista y su aviso de límite");
  for (const src of [menu, newView]) assert.match(src, /<form onSubmit=\{submit\} className="flex flex-1 flex-col gap-4"/);
});

test("F31 «Borrar la vista» dice qué se pierde y cómo recuperarlo", () => {
  assert.match(menu, /deleteViewMessage\(confirm\.view,/);
  assert.doesNotMatch(menu, /message="Esta acción no se puede deshacer\."/);
});

test("F33 «[» y «]» cambian de vista, sin robar teclas a quien escribe ni con un diálogo abierto, y el title lo dice", () => {
  assert.match(switcher, /stepView\(/);
  assert.match(switcher, /addEventListener\("keydown"/);
  assert.match(switcher, /e\.repeat \|\| e\.isComposing \|\| e\.metaKey/);
  assert.match(switcher, /ctrlKey && !e\.getModifierState\("AltGraph"\)/);
  assert.match(switcher, /input, textarea, select/);
  assert.match(switcher, /\[aria-modal="true"\]/);
  assert.match(switcher, /title="[^"]*\[[^"]*\][^"]*"/);
  assert.match(switcher, /aria-keyshortcuts="\[ \]"/);
});
