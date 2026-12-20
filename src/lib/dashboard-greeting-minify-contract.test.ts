import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Producción: «timeZone is not defined» en Inicio. El minificador de Next inlinó `dayKey` en `greetingFor` y dejó
// `{timeZone, …}` (propiedad abreviada) sin renombrar el parámetro. Fuera de este archivo, `timeZone` solo se usa como
// `timeZone: valor`, nunca abreviado, para que el inlinado no pueda dejar un nombre suelto.
const src = readFileSync(new URL("./dashboard-greeting.ts", import.meta.url), "utf8").replace(/^\s*\/\/.*$/gm, "");

test("el saludo no usa la propiedad abreviada `{ timeZone, … }` en las llamadas a Intl", () => {
  assert.doesNotMatch(src, /\{\s*timeZone\s*[,}]/);
});
test("las opciones de Intl nombran la zona de forma explícita", () => {
  assert.ok((src.match(/timeZone: zone/g) ?? []).length >= 4);
});
