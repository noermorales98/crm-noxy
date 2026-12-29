import assert from "node:assert/strict";
import { test } from "node:test";
import { alignLines, formatWordSpot, parseWordSpot, screenSources, sourceLetter, wordIn } from "./kb-reading-marks.ts";

const at = (text: string, offset: number) => {
  const { from, to } = wordIn(text, offset);
  return text.slice(from, to);
};

test("la palabra tocada, sin sus signos", () => {
  const text = "El pago, según el año, se hace hoy.";
  assert.equal(at(text, 0), "El");
  assert.equal(at(text, 5), "pago");
  assert.equal(at(text, 7), "pago", "en el borde derecho sigue siendo esa palabra");
  assert.equal(at(text, 19), "año");
  assert.equal(at(text, text.length), "hoy");
  assert.equal(at("¿…?", 1), "");
});

test("el sitio de la palabra va y vuelve en la dirección, y lo raro se ignora", () => {
  const spot = { line: 12, from: 5, to: 9 };
  assert.deepEqual(parseWordSpot(formatWordSpot(spot)), spot);
  for (const bad of [null, "", "1-2", "a-b-c", "1-2-3-4", "-1-2-3", "99999999-1-2"]) assert.equal(parseWordSpot(bad), null);
});

test("la descripción de una imagen no descoloca las frases que siguen", () => {
  const lines = [
    { kind: "title", source: "Libro" },
    { kind: "figure", source: "Noxy" },
    { kind: "text", source: "Uno." },
    { kind: "text", source: "Noxy cierra." },
  ];
  assert.deepEqual(alignLines("Uno.Noxycierra.", screenSources(lines)), [null, null, { from: 0, to: 4 }, { from: 4, to: 15 }]);
});

test("en una fila, las comas entre celdas no cuentan", () => {
  assert.equal(sourceLetter("uno, dos, tres", "uno dos tres", 4), 3);
  assert.equal(sourceLetter("uno, dos, tres", "uno dos tres", 8), 6);
  assert.equal(sourceLetter("1,5, dos", "1,5 dos", 4), 3, "una coma de la celda sí cuenta");
});
