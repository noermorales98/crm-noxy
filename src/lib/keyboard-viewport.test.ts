import test from "node:test";
import assert from "node:assert/strict";
import { KEYBOARD_MIN_PX, keyboardBox, watchKeyboardBox } from "./keyboard-viewport.ts";

// iOS y Android: el teclado no reduce la página (window.innerHeight), solo el viewport visual.
test("con el teclado abierto, la caja es el viewport visual", () => {
  assert.deepEqual(keyboardBox(812, { height: 500, offsetTop: 0, scale: 1 }), { top: 0, height: 500 });
});

test("si iOS desplaza el viewport visual, la caja empieza donde empieza él", () => {
  assert.deepEqual(keyboardBox(812, { height: 480, offsetTop: 60, scale: 1 }), { top: 60, height: 480 });
});

test("sin teclado no hay caja: la hoja no cambia", () => {
  assert.equal(keyboardBox(812, { height: 812, offsetTop: 0, scale: 1 }), null);
});

test("el hueco de la barra del navegador no cuenta como teclado, el del teclado sí", () => {
  assert.equal(keyboardBox(812, { height: 812 - (KEYBOARD_MIN_PX - 1), offsetTop: 0, scale: 1 }), null);
  assert.deepEqual(keyboardBox(812, { height: 812 - KEYBOARD_MIN_PX, offsetTop: 0, scale: 1 }), { top: 0, height: 812 - KEYBOARD_MIN_PX });
});

test("con zoom del usuario no se toca nada", () => {
  assert.equal(keyboardBox(812, { height: 400, offsetTop: 0, scale: 2 }), null);
});

test("sin visualViewport (navegadores viejos) no hay caja", () => {
  assert.equal(keyboardBox(812, null), null);
});

test("si el navegador sí encoge la página (Android con resizes-content), no hay caja", () => {
  assert.equal(keyboardBox(500, { height: 500, offsetTop: 0, scale: 1 }), null);
});

test("el zoom empieza justo por encima de 1.01 y un offsetTop negativo (rebote de iOS) no saca la caja de la pantalla", () => {
  assert.deepEqual(keyboardBox(812, { height: 500, offsetTop: 0, scale: 1.01 }), { top: 0, height: 500 });
  assert.equal(keyboardBox(812, { height: 500, offsetTop: 0, scale: 1.02 }), null);
  assert.deepEqual(keyboardBox(812, { height: 500, offsetTop: -12, scale: 1 }), { top: 0, height: 500 });
});

function fakeWindow(height: number) {
  const visual = Object.assign(new EventTarget(), { height, offsetTop: 0, scale: 1 });
  return { win: { innerHeight: 812, visualViewport: visual }, visual };
}

test("watchKeyboardBox avisa al abrir, al salir el teclado y al desplazarse, y deja de avisar al soltar", () => {
  const { win, visual } = fakeWindow(812);
  const seen: unknown[] = [];
  const stop = watchKeyboardBox(win, (box) => seen.push(box));
  assert.deepEqual(seen, [null], "no avisó del estado inicial");
  visual.height = 500;
  visual.dispatchEvent(new Event("resize"));
  assert.deepEqual(seen.at(-1), { top: 0, height: 500 }, "no reaccionó al teclado");
  visual.offsetTop = 40;
  visual.dispatchEvent(new Event("scroll"));
  assert.deepEqual(seen.at(-1), { top: 40, height: 500 }, "no reaccionó al desplazamiento del viewport visual");
  visual.height = 812;
  visual.offsetTop = 0;
  visual.dispatchEvent(new Event("resize"));
  assert.equal(seen.at(-1), null, "no soltó la caja al cerrarse el teclado");
  stop();
  const count = seen.length;
  visual.height = 500;
  visual.dispatchEvent(new Event("resize"));
  assert.equal(seen.length, count, "sigue escuchando tras soltar");
});

test("watchKeyboardBox sin visualViewport no hace nada", () => {
  const seen: unknown[] = [];
  const stop = watchKeyboardBox({ innerHeight: 812, visualViewport: null }, (box) => seen.push(box));
  stop();
  assert.deepEqual(seen, []);
});
