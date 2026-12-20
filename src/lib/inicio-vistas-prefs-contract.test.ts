import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Tolerancia de despliegue: si el código llega antes que el SQL, ninguna lectura antigua de la preferencia
// debe pedir la columna nueva (activeViewId). Se comprueba sobre el fuente sin comentarios.
const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

const page = read("../../app/page.tsx");
const prefs = read("../../app/api/dashboard-preferences/route.ts");
const SELECT = /select:\s*\{\s*widgets:\s*true,\s*tabs:\s*true\s*\}/;

function calls(source: string, method: string): string[] {
  return [...source.matchAll(new RegExp(`dashboardPreference\\.${method}\\(([\\s\\S]*?)\\n\\s*\\}\\)`, "g"))].map((m) => m[0]);
}

test("app/page.tsx lee la preferencia antigua con select explícito", () => {
  const found = calls(page, "findUnique");
  assert.equal(found.length, 1);
  for (const call of found) assert.match(call, SELECT);
});

test("/api/dashboard-preferences usa select explícito en sus lecturas y en el upsert", () => {
  const found = [...calls(prefs, "findUnique"), ...calls(prefs, "upsert")];
  assert.equal(found.length, 3);
  for (const call of found) assert.match(call, SELECT);
});

// Si la página cayó al diseño antiguo por un fallo de lectura (la tabla existe), el cliente guarda sin vistas.
// Ese PATCH no debe escribir el diseño antiguo sobre la vista activa real.
const customizer = read("../components/dashboard/DashboardCustomizer.tsx");

test("el cliente sin vistas marca el PATCH antiguo como solo-diseño-antiguo", () => {
  assert.match(customizer, /fetch\("\/api\/dashboard-preferences\?legacy=1"/);
});

test("la ruta antigua no escribe en la vista activa cuando llega ?legacy=1", () => {
  assert.match(prefs, /searchParams\.get\("legacy"\)\s*===\s*"1"/);
  assert.match(prefs, /legacyOnly\s*\?\s*null\s*:\s*await saveToActiveView\(/);
});
