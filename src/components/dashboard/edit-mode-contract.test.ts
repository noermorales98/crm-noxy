import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Crítica de Inicio 2026-12-20, modo edición: F12, F14 (flechas), F16, F17 y F30.
// Los componentes importan UI que node no resuelve: se verifica el fuente sin comentarios.
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const read = (p: string) => strip(readFileSync(new URL(p, import.meta.url), "utf8"));
const customizer = read("./DashboardCustomizer.tsx");
const tabsTable = read("../DashboardWidgets.tsx");
const gridEdit = read("./DashboardGridEdit.tsx");

/** Cuerpo de una función de DashboardCustomizer, desde su cabecera hasta la siguiente función al mismo nivel. */
const fnBody = (name: string): string => {
  const start = customizer.indexOf(`function ${name}(`);
  if (start < 0) return "";
  const rest = customizer.slice(start + 1);
  const next = rest.search(/\n  (?:async )?function \w+\(/);
  return next < 0 ? rest : rest.slice(0, next);
};

test("F12 · la tabla vacía en edición no manda a «Personalizar» y ofrece agregar", () => {
  assert.match(tabsTable, /onAdd\?: \(\) => void/);
  assert.match(tabsTable, /editMode[\s\S]{0,400}Agregar pestañas/);
  assert.match(tabsTable, /action=\{/);
  assert.doesNotMatch(tabsTable, /No hay pestañas en la tabla" body="Pulsa «Personalizar»/);
  assert.match(customizer, /onAdd=\{\(\) => setPickerOpen\(true\)\}/);
});

test("F14 · en una rejilla horizontal las flechas son ← → y dicen «antes» y «después»", () => {
  assert.match(gridEdit, /ArrowLeft01Icon/);
  assert.match(gridEdit, /ArrowRight01Icon/);
  assert.doesNotMatch(gridEdit, /ArrowUp01Icon|ArrowDown01Icon/);
  assert.match(gridEdit, /`Mover \$\{w\.label\} antes`/);
  assert.match(gridEdit, /`Mover \$\{w\.label\} después`/);
  assert.doesNotMatch(gridEdit, /`Subir |`Bajar /);
});

test("F16 · el modo edición dice qué vista se edita y cambiar de vista no lo cierra", () => {
  assert.match(customizer, /Editando «\{[^}]*name\}»/);
  assert.doesNotMatch(fnBody("showView"), /setEditMode\(false\)/);
  assert.match(fnBody("showView"), /setPickerOpen\(false\)/);
});

test("F17 · entrar en edición no abre solo el panel: se abre con «Agregar…»", () => {
  assert.doesNotMatch(fnBody("handleToggleEditMode"), /setPickerOpen\(next\)/);
  assert.match(fnBody("handleToggleEditMode"), /setPickerOpen\(false\)/);
  assert.match(customizer, /onClick=\{\(\) => setPickerOpen\(true\)\}/);
});

test("F30 · «Hoy» se oculta mientras se edita, para que lo editable no baje de pantalla", () => {
  assert.match(customizer, /\{!editMode && \(\s*<Enter index=\{2\}>[\s\S]{0,400}<TodayStrip model=\{today\} \/>/);
});
