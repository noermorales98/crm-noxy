import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Contrato del Lote F (audit de Inicio #7, #8, F11). Los componentes importan UI que node no resuelve: se lee el texto fuente.
const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const customizer = read("./DashboardCustomizer.tsx");
const grid = read("./DashboardGrid.tsx");
const bubble = read("../ai/AiFloatingBubble.tsx");

test("#8 «Personalizar» se ve en todos los tamaños, no solo en escritorio", () => {
  const start = customizer.lastIndexOf("<Button", customizer.indexOf("onClick={handleToggleEditMode}"));
  const button = customizer.slice(start, customizer.indexOf("Personalizar"));
  assert.match(button, /<Button\s+variant="secondary"/, "F14: «Personalizar» usa el Button del sistema");
  assert.match(button, /aria-pressed=\{editMode\}/);
  assert.doesNotMatch(button, /\bhidden\b/, "el botón sigue oculto en pantallas pequeñas");
  assert.doesNotMatch(button, /className=/, "el estilo viene del Button, no de clases a mano");
});

test("#7 el botón de agregar no es fijo: no compite con la burbuja del asistente ni con la barra inferior", () => {
  // Ningún elemento de este archivo lleva posición fija: el botón vive en el flujo, bajo la cabecera.
  assert.doesNotMatch(customizer, /\bfixed\b/, "algo en DashboardCustomizer tiene posición fija");
  assert.match(customizer, /Agregar widgets o pestañas/);
  assert.match(customizer, /onClick=\{\(\) => setPickerOpen\(true\)\}/, "sigue abriendo el panel");
});

test("F11 cada tarjeta en edición tiene Subir y Bajar cableados a su grupo y a su sentido", () => {
  // Cada botón es un bloque <button …>: el de Subir lleva -1 y el de Bajar +1, sin cruzarse.
  const buttons = grid.split("<button").slice(1).map((b) => b.slice(0, b.indexOf("</button>")));
  const up = buttons.find((b) => b.includes("`Subir ${w.label}`"));
  const down = buttons.find((b) => b.includes("`Bajar ${w.label}`"));
  assert.ok(up && down, "faltan los botones Subir y Bajar");
  assert.match(up!, /move\(index, -1\)/);
  assert.match(up!, /aria-disabled=\{index === 0\}/);
  assert.match(down!, /move\(index, 1\)/);
  assert.match(down!, /aria-disabled=\{index === ids\.length - 1\}/);
  // Cada grupo mueve dentro de su propio grupo.
  assert.match(grid, /group="stats"[\s\S]{0,300}moveInGroup\(widgetIds, WIDGET_MAP, "stats", index, delta\)/);
  assert.match(grid, /group="others"[\s\S]{0,300}moveInGroup\(widgetIds, WIDGET_MAP, "others", index, delta\)/);
});

test("F11 en los extremos el botón no se desactiva de verdad (el foco no se pierde) y no se guarda nada", () => {
  assert.doesNotMatch(grid, /(?<![-\w])disabled=\{index/, "disabled suelta el foco al llegar al extremo; usar aria-disabled");
  assert.match(grid, /if \(to < 0 \|\| to >= ids\.length\) return;/);
});

test("F11 tras mover se anuncia la nueva posición a los lectores de pantalla", () => {
  assert.match(grid, /setAnnouncement\(moveMessage\(/);
  assert.match(grid, /role="status" aria-live="polite" className="sr-only"/);
});
