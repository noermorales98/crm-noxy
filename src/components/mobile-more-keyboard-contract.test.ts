import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// El menú «Más» importa UI que node no resuelve: se lee el texto fuente (sin comentarios).
const source = readFileSync(new URL("./MobileMoreSheet.tsx", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

test("la hoja se pone encima del teclado: contenedor y altura salen del viewport visual", () => {
  assert.match(source, /useKeyboardBox\(open\)/, "la hoja no consulta el teclado mientras está abierta");
  const overlay = source.slice(source.indexOf('className="fixed inset-0'), source.indexOf("ref={ref}"));
  assert.match(overlay, /style=\{keyboard \? \{ top: keyboard\.top, height: keyboard\.height, bottom: "auto" \} : undefined\}/, "el contenedor no se limita al viewport visual");
  const sheet = source.slice(source.indexOf("ref={ref}"), source.indexOf('className="crm-sheet-up'));
  assert.match(sheet, /style=\{keyboard \? \{ maxHeight: keyboard\.height, paddingBottom: "1rem" \} : undefined\}/, "la hoja sigue midiendo el 90 % de la pantalla entera");
});

test("sin teclado la hoja conserva su CSS", () => {
  assert.match(source, /max-h-\[90dvh\]/);
  assert.match(source, /pb-\[calc\(1rem\+env\(safe-area-inset-bottom\)\)\]/);
});

test("el hook escucha el viewport visual con el vigilante probado y suelta la caja al cerrar", () => {
  const hook = readFileSync(new URL("../hooks/useKeyboardBox.ts", import.meta.url), "utf8");
  assert.match(hook, /watchKeyboardBox\(window,/, "el hook no usa el vigilante");
  assert.match(hook, /if \(!active\) return;/, "escucha aunque el modal esté cerrado");
  assert.match(hook, /stop\(\);\s*setBox\(null\)/, "no suelta la caja al cerrar");
});
