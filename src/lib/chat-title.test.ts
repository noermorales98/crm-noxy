import assert from "node:assert/strict";
import test from "node:test";
import { CHAT_TITLE_LIMIT, chatTitle } from "./chat-title.ts";

test("el nombre empieza por el tema, no por el saludo", () => {
  assert.equal(chatTitle("Hola, ¿me puedes mostrar las ventas de hoy?"), "Mostrar las ventas de hoy");
  assert.equal(chatTitle("¿Qué citas tengo mañana?"), "Qué citas tengo mañana");
  assert.equal(chatTitle("/guion para Café Altura"), "Guion: para Café Altura");
  assert.equal(chatTitle("/resumen-semanal"), "Resumen semanal");
});

test("corta en una palabra entera y nunca queda vacío", () => {
  const long = chatTitle("Resume todas las conversaciones pendientes con los clientes de la agencia de este trimestre");
  assert.ok(long.length <= CHAT_TITLE_LIMIT && long.endsWith("…"));
  assert.ok(!long.includes(" …"));
  assert.equal(chatTitle("x".repeat(200)).length, CHAT_TITLE_LIMIT);
  assert.equal(chatTitle("hola"), "Hola");
  assert.equal(chatTitle("¿?"), "¿?");
  assert.equal(chatTitle("   "), "Nueva conversación");
});
