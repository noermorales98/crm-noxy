import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Contrato del pulido final de Inicio (audit P3 #22, #23, #25). Los componentes importan UI que node no resuelve: se lee el texto fuente.
const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const read = (p: string) => strip(readFileSync(new URL(p, import.meta.url), "utf8"));
const detail = read("./DetailDialog.tsx");
const lock = read("../ui/useScrollLock.ts");
const tabs = read("../DashboardWidgets.tsx");
const ui = read("../ui/index.ts");

test("#23 el detalle bloquea el desplazamiento del fondo mientras está abierto", () => {
  assert.match(detail, /useScrollLock\(ref, true\)/);
  assert.match(ui, /useScrollLock/, "el hook se exporta desde ui");
});

test("#23 el hook recorre desde el padre del diálogo, bloquea y desbloquea en la limpieza", () => {
  assert.match(lock, /scrollContainers<HTMLElement>\(ref\.current\?\.parentElement \?\? null/);
  assert.match(lock, /locked\.forEach\(lockElement\)/);
  assert.match(lock, /return \(\) => locked\.forEach\(unlockElement\)/);
  assert.match(lock, /scrollbarGutter\s*=\s*"stable"/, "sin salto de maquetación al quitar la barra");
});

test("#22 los enlaces de acción del detalle usan el Button del sistema, no clases a mano", () => {
  assert.match(detail, /buttonClass\(\{ variant: "primary" \}\)/);
  assert.match(detail, /buttonClass\(\{ variant: "secondary" \}\)/);
  assert.doesNotMatch(detail, /bg-action-primary px-4/);
});

test("#25 las pestañas cambian al pasar el cursor y calculan el contador una vez", () => {
  assert.doesNotMatch(tabs, /hover:text-text-secondary/, "el hover repetía el color base");
  assert.match(tabs, /hover:text-text-primary/);
  assert.equal((tabs.match(/tab\.count\(data\)/g) ?? []).length, 1, "el contador se calcula una vez por pestaña");
});
