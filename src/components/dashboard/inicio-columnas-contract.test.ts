import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Crítica de Inicio 2026-12-26 (F1, F3, F4). Los componentes importan UI que node no resuelve: se lee el texto fuente.
const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const customizer = read("./DashboardCustomizer.tsx");
const grid = read("./DashboardGrid.tsx");
const gridEdit = read("./DashboardGridEdit.tsx");
const today = read("./TodayStrip.tsx");
const widgets = read("../../lib/dashboardWidgets.tsx");

test("F1 el acompañante de «Hoy» no se repite en la rejilla y en edición vuelve a ella", () => {
  assert.match(customizer, /const companion = editMode \? null : companionWidget\(widgets, WIDGET_MAP\)/);
  assert.match(customizer, /companionId=\{companion\}/);
  assert.match(grid, /all\.filter\(\(id\) => id !== companionId\)/);
});

test("F1 el acompañante conserva el aviso «No se pudo cargar»", () => {
  assert.match(customizer, /<DashboardWidget id=\{companion\} data=\{data\} failedKeys=\{failedKeys\} \/>/);
  assert.match(grid, /export function DashboardWidget[\s\S]{0,400}WidgetLoadError/);
});

test("F3 cada cifra lleva su icono al leer y al editar, y cada tarjeta el de su widget", () => {
  assert.match(grid, /icon: WIDGET_MAP\[id\]\.icon/);
  assert.match(gridEdit, /icon: w\.icon/);
  assert.equal((widgets.match(/<WidgetCard /g) ?? []).length, (widgets.match(/<WidgetCard icon=/g) ?? []).length);
});

test("F4 el icono del tipo de fila es decorativo: el tipo sigue escrito", () => {
  assert.match(today, /<span aria-hidden="true" className=\{cn\("flex size-8[^>]*TYPE_ICON\[row\.source\]/);
  assert.match(today, /\{typeLabel\(row\)\}/);
});

test("la barra de mensualidades usa los totales de todos los clientes, no las filas de la lista recortada", () => {
  const start = widgets.indexOf('id: "client_payments_list"');
  const block = widgets.slice(start, widgets.indexOf('\n    id: "', start + 10));
  assert.match(block, /dataKeys: \["clientPaymentsList", "clientPaymentStats"\]/);
  assert.match(block, /activeCount \?\? 0\) - pending/);
  assert.doesNotMatch(block, /rows\.(length|filter)/);
});
