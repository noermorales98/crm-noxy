import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Crítica de Inicio 2026-12-20, F13 y F15 (decididos por la dueña). Los componentes importan UI que node no resuelve: se lee el texto fuente.
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const read = (p: string) => strip(readFileSync(new URL(p, import.meta.url), "utf8"));
const customizer = read("./DashboardCustomizer.tsx");
const edit = read("./DashboardGridEdit.tsx");
const statStrip = read("../ui/StatStrip.tsx");

/** La barra de edición: desde su condición de montaje hasta donde empieza «Hoy». */
const bar = () => {
  const start = customizer.indexOf('(editMode || saveStatus === "error") && (');
  const end = customizer.indexOf("{!editMode && (", start);
  assert.ok(start > 0 && end > start, "no se encuentra la barra de edición");
  return customizer.slice(start, end);
};

test("F15 la barra de edición es pegajosa arriba (no fixed) y por encima de las tarjetas", () => {
  assert.match(bar(), /sticky top-\d/);
  assert.match(bar(), /z-30/, "las barras de herramientas de las tarjetas son z-20");
  assert.doesNotMatch(customizer, /\bfixed\b/, "la burbuja del asistente y la barra inferior no deben tapar nada: sigue sin haber nada fixed");
});

test("F15 la barra lleva «Listo» y el estado de guardado", () => {
  const b = bar();
  assert.match(b, /onClick=\{handleToggleEditMode\}/);
  assert.match(b, />\s*Listo\s*</);
  for (const t of ["Guardando…", "Guardado", "Reintentar", "Deshacer", "Agregar widgets o pestañas", "Editando «"]) assert.ok(b.includes(t), `falta «${t}» en la barra`);
});

test("F15 en edición el encabezado ya no repite «Listo»: solo ofrece «Personalizar» fuera de ella", () => {
  const from = customizer.indexOf("actions={");
  const actions = customizer.slice(from, customizer.indexOf("\n        />", from));
  assert.match(actions, /!editMode &&/);
  assert.doesNotMatch(actions, /Listo/);
  assert.match(actions, /Personalizar/);
});

test("F15 el foco pasa a «Listo» al entrar en edición y vuelve a «Personalizar» al salir", () => {
  assert.match(customizer, /id="dashboard-listo"/);
  assert.match(customizer, /id="dashboard-personalizar"/);
  assert.match(customizer, /getElementById\(editMode \? "dashboard-listo" : "dashboard-personalizar"\)\?\.focus\(\)/);
  assert.match(customizer, /prevEditMode\.current === editMode\) return/, "no mueve el foco en el primer render");
});

test("F13 StatStrip exporta la celda para reutilizarla en edición", () => {
  assert.match(statStrip, /export function StatCell\(/);
  assert.match(statStrip, /<StatCell\b/, "la franja de lectura usa la misma celda");
});

test("F13 las cifras se editan sobre la franja: misma rejilla, mismas celdas, con los controles dentro", () => {
  assert.match(edit, /statLayout\(/);
  assert.match(edit, /<StatCell\b/);
  assert.match(edit, /statGridClass\(/, "la rejilla con divisores de la franja, compartida con la lectura");
  assert.match(edit, /statSpanClass\(/, "el mismo reparto de columnas");
  assert.match(edit, /\.stat\?\.\(data\)/, "la cifra de la celda sale del mismo stat() que usa la lectura");
});

test("F13 los controles de cada tarjeta son uno solo para cifras y widgets", () => {
  const defs = edit.match(/function EditControls\(/g) ?? [];
  assert.equal(defs.length, 1);
  assert.ok((edit.match(/<EditControls\b/g) ?? []).length >= 2, "cifras y widgets usan los mismos controles");
});
