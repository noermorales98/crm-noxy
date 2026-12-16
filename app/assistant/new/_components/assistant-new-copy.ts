// Texto de la pantalla nueva del asistente. Habla del trabajo del CRM (deals, tareas, citas, contenido, correo),
// no de diseño: los ejemplos son preguntas reales que el equipo le hace a sus datos.
export const ASSISTANT_NEW_COPY = {
  subtitle: "Pregúntale a tu CRM o pídele que haga algo por ti.",
  promptLabel: "Escribe una pregunta o una tarea para el asistente",
  promptHint: "Presiona Enter para enviar o Shift + Enter para una nueva línea. Escribe / para ver las habilidades.",
  sendLabel: "Enviar mensaje",
  prompts: [
    "¿Qué deals necesitan seguimiento esta semana?",
    "Resume mis tareas vencidas",
    "¿Qué citas tengo mañana?",
    "Redacta un correo de seguimiento para un deal",
    "¿Qué contenido va atrasado?",
  ],
} as const;

const TIME_GREETINGS = {
  morning: "Buenos días",
  afternoon: "Buenas tardes",
  evening: "Buenas noches",
} as const;

const EXTRA_GREETINGS = ["¿En qué te ayudo?", "¿Qué hacemos hoy?"] as const;

export function timeOfDayGreeting(hour: number): string {
  if (hour >= 5 && hour < 12) return TIME_GREETINGS.morning;
  if (hour >= 12 && hour < 19) return TIME_GREETINGS.afternoon;
  return TIME_GREETINGS.evening;
}

export function firstName(name: string | null | undefined): string | null {
  const trimmed = name?.trim();
  if (!trimmed) return null;
  const [given] = trimmed.split(/\s+/);
  return given || null;
}

export function assistantGreetingOptions(name: string | null | undefined, hour: number): string[] {
  const given = firstName(name);
  const options = [timeOfDayGreeting(hour), ...EXTRA_GREETINGS];
  if (given) options.push(`Hola, ${given}`);
  return options;
}

export function pickAssistantGreeting(
  name: string | null | undefined,
  now: Date,
  random: () => number = Math.random,
): string {
  const options = assistantGreetingOptions(name, now.getHours());
  const index = Math.min(options.length - 1, Math.max(0, Math.floor(random() * options.length)));
  return options[index];
}
