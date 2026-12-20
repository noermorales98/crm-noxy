import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { centeredMenuTop } from "./menu-placement.ts";

test("sin barra lateral (<1024 px) el menú se centra en la pantalla, 8 px bajo el botón", () => {
  assert.equal(centeredMenuTop(100, 390), 108);
  assert.equal(centeredMenuTop(64.5, 768), 72.5);
  assert.equal(centeredMenuTop(100, 1023), 108);
});

test("con barra lateral (≥1024 px) no se centra: sigue anclado al botón", () => {
  assert.equal(centeredMenuTop(100, 1024), null);
  assert.equal(centeredMenuTop(100, 1440), null);
});

const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const controls = strip(readFileSync(new URL("../components/PageControls.tsx", import.meta.url), "utf8"));

test("el menú de las acciones de la cabecera usa la colocación centrada y cabe en pantallas estrechas", () => {
  assert.match(controls, /centeredMenuTop\(/);
  assert.match(controls, /fixed left-1\/2 -translate-x-1\/2/);
  assert.match(controls, /w-\[min\(14rem,calc\(100vw-2rem\)\)\]/);
});

test("el menú centrado (posición fija) se cierra al hacer scroll o cambiar de tamaño, para no quedar suelto del botón", () => {
  assert.match(controls, /addEventListener\("scroll", close, true\)/);
  assert.match(controls, /addEventListener\("resize", close\)/);
  assert.match(controls, /removeEventListener\("scroll", close, true\)/);
});
