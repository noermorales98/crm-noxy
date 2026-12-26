import assert from "node:assert/strict";
import test from "node:test";
import { CHAT_TITLE_LIMIT, chatTitle, distinctTitle } from "./chat-title.ts";

test("el nombre empieza por el tema, no por el saludo", () => {
  assert.equal(chatTitle("Hola, ¿me puedes mostrar las ventas de hoy?"), "Ventas de hoy");
  assert.equal(chatTitle("¿Qué citas tengo mañana?"), "Citas mañana");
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

test("quita de la pregunta lo que no dice el tema, sin cambiar el sentido", () => {
  for (const [asked, name] of [
    ["¿Qué citas faltan por confirmar?", "Citas por confirmar"],
    ["¿Qué cotizaciones están enviadas?", "Cotizaciones enviadas"],
    ["¿Qué contenido va atrasado?", "Contenido atrasado"],
    ["¿Cuántas cotizaciones tenemos?", "Cuántas cotizaciones"],
    ["¿Cuántas cotizaciones tengo pendientes?", "Cotizaciones pendientes"],
    ["¿Qué tal van las ventas?", "Qué tal van las ventas"],
    ["¿Qué más hay pendiente?", "Qué más hay pendiente"],
    ["Quiero ver La Casa Azul", "La Casa Azul"],
    ["Hola, la verdad no entiendo", "La verdad no entiendo"],
    ["Muestra gratis para Ana", "Muestra gratis para Ana"],
    ["/guion: Café Altura", "Guion: Café Altura"],
    ["Resume mis tareas vencidas", "Resume mis tareas vencidas"],
    ["¿Qué hay para hoy?", "Qué hay para hoy"],
    ["¿Qué día hay reunión?", "Qué día hay reunión"],
    ["¿Qué es un pipeline?", "Qué es un pipeline"],
    ["¿Cómo van las ventas?", "Cómo van las ventas"],
    ["¿Qué clientes no han pagado?", "Qué clientes no han pagado"],
  ]) assert.equal(chatTitle(asked), name);
});

test("un nombre repetido lleva la fecha, y si también existe, la hora", () => {
  const now = new Date("2026-12-26T19:32:00Z");
  const name = (title: string, taken: string[]) => distinctTitle(title, taken, now, "America/Cancun");
  assert.equal(name("Cómo van las ventas", ["Otra cosa"]), "Cómo van las ventas");
  assert.equal(name("Cómo van las ventas", ["como van las ventas"]), "Cómo van las ventas · 26 dic");
  assert.equal(name("Cómo van las ventas", ["Cómo van las ventas", "Cómo van las ventas · 26 dic"]), "Cómo van las ventas · 14:32");
  const long = name("Cotizaciones esperando firma", ["Cotizaciones esperando firma"]);
  assert.ok(long.length <= CHAT_TITLE_LIMIT && long.endsWith("… · 26 dic"), long);
});

test("un mensaje enorme o lleno de emojis no rompe el nombre", () => {
  assert.doesNotMatch(chatTitle("🎉".repeat(40)), /[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
  const start = performance.now();
  chatTitle(`a${"?".repeat(100_000)}b`);
  assert.ok(performance.now() - start < 200);
});
