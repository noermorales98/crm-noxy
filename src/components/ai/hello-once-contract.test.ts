import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// F28 de la crítica de Inicio: el «¡Hola!» del agente sale una sola vez por persona, no en cada sesión.
const src = readFileSync(new URL("./AiFloatingBubble.tsx", import.meta.url), "utf8");
const block = src.slice(src.indexOf("El «¡Hola!» del agente"), src.indexOf("}, [screenAgent.id, isOpen]);"));

test("F28 el saludo se recuerda en localStorage, no en sessionStorage", () => {
  assert.match(block, /localStorage\.getItem\(key\)/);
  assert.match(block, /localStorage\.setItem\(key, "1"\)/);
  assert.doesNotMatch(block, /sessionStorage/);
});
test("F28 sin almacenamiento disponible no saluda (no molesta en cada carga)", () => {
  assert.match(block, /catch \{\s*return;\s*\}/);
});
