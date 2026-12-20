import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Contrato del lote móvil de la critique (F1, F4, F17). Los componentes importan UI que node no resuelve: se lee el texto fuente.
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const read = (p: string) => strip(readFileSync(new URL(p, import.meta.url), "utf8"));
const picker = read("./WidgetPicker.tsx");
const today = read("./TodayStrip.tsx");
const dialog = read("./DetailDialog.tsx");
// La capa de los diálogos vive en un solo sitio (ui/icon-button-class.ts): se lee de ahí.
const layer = read("../ui/icon-button-class.ts").match(/dialogLayerClass = "fixed inset-0 z-\[(\d+)\]"/);
// Capa real de las barras móviles fijas: los paneles deben quedar por encima de la mayor.
const barZ = ["../MobileTopBar.tsx", "../MobileBottomTabBar.tsx"].map((p) => Number(read(p).match(/z-\[(\d+)\]/)?.[1]));
const BARS_Z = Math.max(...barZ);

test("F1 el panel de agregar queda por encima de las barras móviles (z-55)", () => {
  assert.match(picker, /className=\{`\$\{dialogLayerClass\} flex justify-end`\}/, "el panel no usa la capa compartida");
  const m = layer;
  assert.ok(m, "no se encontró la capa compartida");
  assert.ok(BARS_Z >= 55, "no se leyó la capa de las barras móviles");
  assert.ok(Number(m![1]) > BARS_Z, `el panel usa z-${m![1]}, por debajo de las barras móviles (z-${BARS_Z})`);
});

test("F1 el detalle también queda por encima de las barras móviles", () => {
  assert.match(dialog, /className=\{`\$\{dialogLayerClass\} flex items-center/, "el detalle no usa la capa compartida");
  const m = layer;
  assert.ok(m, "no se encontró la capa compartida");
  assert.ok(Number(m![1]) > BARS_Z, `el detalle usa z-${m![1]}, por debajo de las barras móviles (z-${BARS_Z})`);
});

test("F4 el título de las filas de «Hoy» pasa a dos líneas en móvil y no se trunca a una", () => {
  assert.match(today, /max-sm:line-clamp-2/, "el título no admite dos líneas en móvil");
  assert.match(today, /sm:truncate/, "en escritorio sigue en una línea");
  assert.match(today, /flex-col[^"]*sm:flex-row/, "el «cuándo» no baja a su propia línea en móvil");
  assert.doesNotMatch(today, /className="block truncate text-sm font-semibold/, "el título sigue truncado en todos los tamaños");
});

test("F17 el cierre del detalle mide 44 px y las acciones quedan fijas al pie", () => {
  const close = dialog.slice(dialog.indexOf('aria-label="Cerrar detalle"') - 200, dialog.indexOf('aria-label="Cerrar detalle"') + 200);
  assert.match(close, /size-11/, "el botón de cerrar no mide 44 px");
  assert.doesNotMatch(close, /size-8/);
  assert.match(dialog, /sticky bottom-0[^"]*border-t/, "las acciones no quedan fijas al pie del diálogo");
});

test("F15 en móvil la barra de edición no lleva el asa: Mover antes, Mover después y Quitar caben en la tarjeta", () => {
  const grid = read("./DashboardGrid.tsx") + read("./DashboardGridEdit.tsx");
  const handle = grid.slice(grid.indexOf("dragHandleProps") - 50, grid.indexOf("`Mover ${w.label}`") + 30);
  assert.match(handle, /max-sm:hidden/, "el asa sigue ocupando 44 px en móvil");
  assert.match(grid, /`Mover \$\{w\.label\} antes`/);
  assert.match(grid, /`Mover \$\{w\.label\} después`/);
});
