import assert from "node:assert/strict";
import test from "node:test";
// @ts-expect-error Node's native TypeScript runner requires an explicit extension.
import {
  ASSISTANT_NEW_COPY,
  assistantGreetingOptions,
  pickAssistantGreeting,
} from "./assistant-new-copy.ts";

test("assistant new experience talks about the CRM, not design references", () => {
  assert.equal(ASSISTANT_NEW_COPY.subtitle, "Pregúntale a tu CRM o pídele que haga algo por ti.");
  assert.equal(ASSISTANT_NEW_COPY.promptLabel, "Escribe una pregunta o una tarea para el asistente");
  assert.equal(
    ASSISTANT_NEW_COPY.promptHint,
    "Presiona Enter para enviar o Shift + Enter para una nueva línea. Escribe / para ver las habilidades.",
  );
  assert.equal(ASSISTANT_NEW_COPY.sendLabel, "Enviar mensaje");
  assert.deepEqual(ASSISTANT_NEW_COPY.prompts, [
    "¿Qué deals necesitan seguimiento esta semana?",
    "Resume mis tareas vencidas",
    "¿Qué citas tengo mañana?",
    "Redacta un correo de seguimiento para un deal",
    "¿Qué contenido va atrasado?",
  ]);
  // Nada de la plantilla original: ni referencias de diseño ni «ChatBot».
  const all = JSON.stringify(ASSISTANT_NEW_COPY);
  assert.doesNotMatch(all, /referencia|ChatBot|cristal|landing page/i);
});

test("assistant greeting stays short and follows the hour and name", () => {
  const morning = new Date(2026, 9, 8, 9, 0, 0);
  const afternoon = new Date(2026, 9, 8, 15, 0, 0);
  const night = new Date(2026, 9, 8, 21, 0, 0);

  assert.deepEqual(assistantGreetingOptions("Noeli Morales", morning.getHours()), [
    "Buenos días",
    "¿En qué te ayudo?",
    "¿Qué hacemos hoy?",
    "Hola, Noeli",
  ]);
  assert.deepEqual(assistantGreetingOptions(null, afternoon.getHours()), [
    "Buenas tardes",
    "¿En qué te ayudo?",
    "¿Qué hacemos hoy?",
  ]);
  assert.deepEqual(assistantGreetingOptions("  ", night.getHours()), [
    "Buenas noches",
    "¿En qué te ayudo?",
    "¿Qué hacemos hoy?",
  ]);

  const options = assistantGreetingOptions("Noeli", morning.getHours());
  assert.equal(pickAssistantGreeting("Noeli Morales", morning, () => 0), options[0]);
  assert.equal(pickAssistantGreeting("Noeli Morales", morning, () => 0.99), options[options.length - 1]);
  for (const phrase of options) {
    assert.ok(phrase.length <= 24);
  }
});
