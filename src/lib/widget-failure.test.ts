import assert from "node:assert/strict";
import test from "node:test";
import { widgetLoadFailed } from "./widget-failure.ts";

// F26: un widget cuya lectura falló dice «No se pudo cargar», no «No hay…» ni un 0 inventado.
test("F26 falla si alguna de sus claves falló y no llegó", () => {
  assert.equal(widgetLoadFailed(["a", "b"], ["b"], { a: 1 }), true);
});
test("F26 no falla si la clave que falló ya llegó (otra petición la trajo)", () => {
  assert.equal(widgetLoadFailed(["a"], ["a"], { a: [] }), false);
});
test("F26 no falla si ninguna de sus claves falló", () => {
  assert.equal(widgetLoadFailed(["a"], ["z"], {}), false);
  assert.equal(widgetLoadFailed(["a"], [], {}), false);
});
test("F26 un widget sin claves nunca falla", () => {
  assert.equal(widgetLoadFailed([], ["z"], {}), false);
});
test("F26 un 0 o una lista vacía que sí llegó no cuenta como fallo", () => {
  assert.equal(widgetLoadFailed(["n"], ["n"], { n: 0 }), false);
});
