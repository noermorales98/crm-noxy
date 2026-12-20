import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Contrato del Lote H (critique de Inicio F20, F25, F26). Los componentes importan UI que node no resuelve: se lee el texto fuente.
const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const strip = read("./StatStrip.tsx");
const today = read("../dashboard/TodayStrip.tsx");

// Sin comentarios: una palabra solo en un comentario no cuenta.
const code = strip.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");

test("F20 la rejilla usa gap-px sobre fondo de línea y el reparto de statLayout, aplicado a cada celda", () => {
  assert.match(code, /statLayout\(items\.length\)/);
  // La rejilla se arma en `statGridClass` (la comparte la edición de Inicio, F13) y la franja la aplica a su <dl>.
  assert.match(code, /<dl className=\{statGridClass\(lgCols\)\}/, "la franja usa la rejilla compartida");
  assert.match(code, /cn\("[^"]*\bgap-px\b[^"]*\bbg-line\b[^"]*", LG_COLS\[lgCols\]\)/, "rejilla con gap-px, bg-line y columnas de lg");
  assert.match(code, /\bborder border-line\b/, "borde exterior");
  assert.match(code, /statSpanClass\(baseSpans\[index\], lgSpans\[index\]\)/, "cada celda recibe su reparto");
  assert.match(code, /BASE_SPAN\[baseSpan\]/);
  assert.match(code, /LG_SPAN\[lgSpan\]/);
  // Los divisores ya no dependen de border-l / border-t por celda.
  assert.doesNotMatch(code, /\bborder-l\b|\bborder-t\b|index % 2|index % 4/);
  // Sin cifras no se pinta una caja vacía.
  assert.match(code, /if \(items\.length === 0\) return null;/);
});

test("F20 el span de escritorio es siempre una clase explícita (el col-span-2 de móvil no se hereda)", () => {
  for (const n of [1, 2, 3, 4, 5]) assert.match(code, new RegExp(`${n}: "lg:col-span-${n}"`), `falta lg:col-span-${n}`);
  assert.match(code, /BASE_SPAN[^=]*= \{ 1: "", 2: "col-span-2" \}/);
});

test("F25 el enlace de la celda no repite la etiqueta con un sr-only; el dt se oculta a lectores cuando hay enlace", () => {
  assert.doesNotMatch(strip, /sr-only">\{label\}: /);
  assert.match(strip, /aria-label=\{linkName\(label, value\)\}/, "el enlace se nombra una sola vez");
  assert.match(strip, /<dt[^>]*aria-hidden=\{href \? true : undefined\}/);
});

test("F26 la cifra va a 24 px y el título de «Hoy» a 16 px, dentro de la escala de DESIGN.md", () => {
  assert.doesNotMatch(strip, /text-\[28px\]|text-\[15px\]/);
  assert.match(strip, /\btext-2xl\b/);
  assert.doesNotMatch(today, /text-\[15px\]/);
  assert.match(today, /<h2[^>]*className="text-base font-semibold/);
});
