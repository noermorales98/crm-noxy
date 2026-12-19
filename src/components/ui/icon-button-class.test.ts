import assert from "node:assert/strict";
import test from "node:test";
import { dialogLayerClass, iconButtonClass } from "./icon-button-class.ts";

test("el botón de icono mide 32 px en tarjeta y 44 px en móvil en la variante de pestaña", () => {
  assert.match(iconButtonClass({ variant: "outlined" }), /\bsize-8\b/);
  assert.match(iconButtonClass({ variant: "ghost" }), /\bsize-11\b/);
  assert.match(iconButtonClass({ variant: "ghost" }), /\blg:size-7\b/);
});

test("la variante con borde lleva borde y fondo elevado; la fantasma, no", () => {
  assert.match(iconButtonClass({ variant: "outlined" }), /\bborder-line\b/);
  assert.match(iconButtonClass({ variant: "outlined" }), /\bbg-surface-elevated\b/);
  assert.doesNotMatch(iconButtonClass({ variant: "ghost" }), /\bborder-line\b/);
});

test("el tono peligro cambia el hover a rojo sin tocar el resto", () => {
  assert.match(iconButtonClass({ variant: "outlined", tone: "danger" }), /hover:!?text-danger/);
  assert.doesNotMatch(iconButtonClass({ variant: "outlined" }), /text-danger/);
});

test("todos los botones de icono se desactivan visualmente con aria-disabled y conservan el foco global", () => {
  for (const variant of ["outlined", "plain", "ghost"] as const) {
    assert.match(iconButtonClass({ variant }), /aria-disabled:opacity-40/);
    assert.doesNotMatch(iconButtonClass({ variant }), /outline-none/, "el anillo de foco global no se anula");
  }
});

test("la variante plana mide 32 px sin borde ni fondo (el asa de las pestañas)", () => {
  assert.match(iconButtonClass({ variant: "plain" }), /\bsize-8\b/);
  assert.doesNotMatch(iconButtonClass({ variant: "plain" }), /\bborder-line\b|\bbg-surface-elevated\b/);
});

test("className se añade al final y no sustituye nada", () => {
  const c = iconButtonClass({ variant: "outlined", className: "max-sm:hidden" });
  assert.ok(c.endsWith("max-sm:hidden"));
});

test("la capa de diálogo es fija, a pantalla completa y por encima de las barras móviles (z-60)", () => {
  assert.equal(dialogLayerClass, "fixed inset-0 z-[60]");
});
