import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const widgets = readFileSync(new URL("./dashboardWidgets.tsx", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");

test("F13 la cifra de MRR se llama «Ingreso recurrente», sin jerga", () => {
  assert.doesNotMatch(widgets, /MRR clientes/);
  assert.match(widgets, /label: "Ingreso recurrente"/);
  assert.match(widgets, /label="Ingreso recurrente"/);
});

test("F16 el EmptyState muerto de dashboard/ ya no existe", () => {
  assert.equal(existsSync(new URL("../components/dashboard/EmptyState.tsx", import.meta.url)), false);
});
