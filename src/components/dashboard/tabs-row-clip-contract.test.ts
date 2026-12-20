import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Con una vista de muchas pestañas, el texto `sr-only` de «Ver todo» (position: absolute) se salía del recorte de la fila
// y ensanchaba el documento (+87 px de desplazamiento horizontal a 537 px; comprobado en el navegador). La fila que
// desplaza debe ser el bloque contenedor del absoluto para recortarlo (regla 22).
const source = readFileSync(new URL("../DashboardWidgets.tsx", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");

test("la fila de pestañas con desplazamiento es contenedor de su texto sr-only", () => {
  const row = source.match(/<div className="([^"]*overflow-x-auto[^"]*)">/);
  assert.ok(row, "existe la fila con overflow-x-auto");
  assert.match(row[1], /(^|\s)relative(\s|$)/, "la fila lleva `relative`");
  assert.match(source, /className="sr-only"/, "el texto para lectores de pantalla sigue ahí");
});
