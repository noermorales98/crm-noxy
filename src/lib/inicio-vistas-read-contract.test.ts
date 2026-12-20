import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");

const page = read("../../app/page.tsx");

test("la lectura de vistas va fuera de withDbFallback", () => {
  assert.match(page, /readViews\(/);
  assert.match(page, /createPrismaViewStore\(\)/);
  // Cada withDbFallback( ... ) se cierra en su `,\n    null,\n  );` / `EMPTY_DASHBOARD,\n    );`: se aísla por apertura hasta su cierre.
  const blocks = [...page.matchAll(/withDbFallback\(([\s\S]*?)\n\s*\);/g)].map((m) => m[0]);
  assert.ok(blocks.length >= 2);
  for (const b of blocks) {
    assert.doesNotMatch(b, /readViews|createPrismaViewStore|store\.list/);
  }
});

test("la preferencia antigua conserva select { widgets, tabs }", () => {
  assert.match(page, /select:\s*\{\s*widgets:\s*true,\s*tabs:\s*true\s*\}/);
});

test("lecturas en paralelo: la preferencia y las vistas se lanzan antes de esperarlas", () => {
  assert.match(page, /Promise\.all\(\[/);
});

test("la página no escribe: sin ensureViews, createView ni saveLayout", () => {
  assert.doesNotMatch(page, /ensureViews|createView|saveLayout|setActiveView|renameView|deleteView|restoreView/);
});

test("la página pasa views y activeViewId al personalizador", () => {
  assert.match(page, /<DashboardCustomizer[^>]*\bviews=\{/);
  assert.match(page, /<DashboardCustomizer[^>]*\bactiveViewId=\{/);
});

test("la página no importa shared.ts de la API", () => {
  assert.doesNotMatch(page, /api\/dashboard-views/);
});
