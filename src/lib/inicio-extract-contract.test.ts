import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

// Contrato de extract de Inicio (audit 14/20, P2-6): lo repetido a mano vive en la librería de UI.
function read(path: string): string {
  const url = new URL(path, import.meta.url);
  assert.ok(existsSync(url), `falta ${path}`);
  return readFileSync(url, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

test("P2-6 las etiquetas de las pestañas usan Chip, no un Badge propio en mayúsculas y mono", () => {
  const tabs = read("./dashboardTabs.tsx");
  assert.doesNotMatch(tabs, /function Badge\b/);
  assert.doesNotMatch(tabs, /font-mono/);
  assert.match(tabs, /from "@\/src\/components\/ui"/);
  assert.match(tabs, /<Chip tone=/);
  const chip = read("../components/ui/Chip.tsx");
  assert.match(chip, /warn:\s*"bg-warning-soft text-warning"/);
  assert.match(chip, /info:\s*"bg-tone-blue-soft text-tone-blue"/);
});

test("P2-6 los botones de icono de edición salen de iconButtonClass", () => {
  for (const f of ["../components/dashboard/DashboardGridEdit.tsx", "../components/dashboard/DashboardTabsEdit.tsx"]) {
    const src = read(f);
    assert.match(src, /iconButtonClass\(/, `${f} usa el helper`);
    assert.doesNotMatch(src, /rounded-\[8px\]/, `${f} ya no repite la clase a mano`);
  }
  assert.match(read("../components/ui/index.ts"), /iconButtonClass/);
});

test("P2-6 el detalle y el panel de widgets comparten la capa de diálogo", () => {
  for (const f of ["../components/dashboard/DetailDialog.tsx", "../components/dashboard/WidgetPicker.tsx"]) {
    const src = read(f);
    assert.match(src, /dialogLayerClass/, `${f} usa la capa compartida`);
    assert.doesNotMatch(src, /fixed inset-0 z-\[60\]/, `${f} no repite la capa`);
  }
});
