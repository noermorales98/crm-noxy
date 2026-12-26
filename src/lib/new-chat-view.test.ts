import assert from "node:assert/strict";
import test from "node:test";
import { isPlainClick, newChatStep } from "./new-chat-view.ts";

test("la primera respuesta cambia la dirección sin tocar el chat", () => {
  assert.equal(newChatStep("/assistant/new", "/assistant/new", null), "stay");
  assert.equal(newChatStep("/assistant/new", "/assistant/new", "a"), "stay");
  assert.equal(newChatStep("/assistant/new", "/assistant/a", "a"), "stay");
});

test("volver a «nuevo» desde el chat que nació aquí vacía la pantalla", () => {
  assert.equal(newChatStep("/assistant/a", "/assistant/new", "a"), "restart");
});

test("la dirección de un chat que esta pantalla no tiene lo abre", () => {
  assert.equal(newChatStep("/assistant/new", "/assistant/a", null), "open");
  assert.equal(newChatStep("/assistant/a", "/assistant/a", null), "open");
  assert.equal(newChatStep("/assistant/new", "/assistant/b", "a"), "open");
});

test("salir del asistente no hace nada", () => {
  assert.equal(newChatStep("/assistant/new", "/contenido", null), "stay");
});

test("con una tecla pulsada el enlace no vacía el chat abierto", () => {
  const keys = { metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };
  assert.equal(isPlainClick(keys), true);
  for (const key of Object.keys(keys)) assert.equal(isPlainClick({ ...keys, [key]: true }), false);
});
