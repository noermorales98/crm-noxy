// Arma el prompt de sistema del asistente. Puro: sin red ni base de datos.
//
// Regla de fondo: el registro que la persona tiene abierto (cita, deal, contacto…) es lo MÁS importante y nunca se recorta
// por culpa del resumen general del CRM. Antes iba al final y un recorte a 16 000 caracteres podía cortarlo.

/** Caracteres del resumen del CRM + lo relevante para la pregunta (sin contar el registro abierto ni las instrucciones). */
export const CONTEXT_BUDGET = 22_000;
/** Tope del registro abierto: lo bastante grande para varias notas completas. */
export const RECORD_BUDGET = 9_000;
/** El resumen general nunca baja de esto aunque el registro sea largo. */
const MIN_SUMMARY = 4_000;
/** Lo relevante para la pregunta (marca mencionada, coincidencias) tiene su propio lugar. */
const RELEVANT_BUDGET = 4_000;

/** Cómo se escribe una respuesta. Va con las instrucciones de acciones, en todos los chats. */
export const ANSWER_STYLE = [
  "=== CÓMO RESPONDER ===",
  "1. Empieza por la conclusión: una frase con la cifra o el nombre que contesta la pregunta. Sin saludo, sin repetir la pregunta y sin anunciar lo que vas a hacer.",
  "2. Sé breve: unas 120 palabras como máximo, salvo que pidan un texto (correo, guion, ideas) o más detalle.",
  "3. Una idea por frase y palabras corrientes. Usa una lista solo si hay tres o más elementos distintos y una tabla solo si se comparan dos o más datos de cada uno. Sin título si la respuesta tiene un solo tema.",
  "4. No digas lo mismo dos veces. Si hay un gráfico, no copies sus números en una lista. Junta lo que está en cero en una frase: «julio, septiembre y octubre sin ventas».",
  "5. No saques tendencias de pocos casos: «100 % (1 de 1)» es una sola venta, no una buena tasa. Dilo así.",
  "6. Cada importe con su moneda. Nunca sumes ni compares importes de monedas distintas.",
  "7. Si falta un dato, dilo en una frase y di dónde se registra si lo sabes. No lo inventes.",
  "8. Termina con un siguiente paso concreto solo si ayuda a decidir, en una frase.",
  "9. Nunca enseñes ids, corchetes, nombres internos de series ni hables de «contexto», «datos exactos» o «bloques».",
  "10. Sin emojis ni emoticonos, tampoco en títulos ni en las tarjetas de acción.",
].join("\n");

const clean = (text: string) => text.replace(/[═─┌┐└┘├┤┬┴┼│]/g, "-").replace(/•/g, "-");

const REFERENCE_RULES = [
  "=== REGISTRO ABIERTO (PRIORIDAD MÁXIMA) ===",
  "La persona está viendo ahora el registro que aparece abajo. Cuando diga «esta cita», «esta persona», «este contacto», «este deal», «esta cotización», «aquí», «esto» o «él/ella» sin dar un nombre, se refiere a ESE registro: úsalo y NO preguntes a quién se refiere.",
  "Si falta un dato (por ejemplo el correo del destinatario), dilo claramente; nunca lo inventes. Si lo único que falta es el correo, redacta igual el mensaje con lo que sí sabes del registro (las notas, lo acordado, los pasos) y deja vacío el campo «to» de la tarjeta para que la persona lo complete. No pidas el tema si el registro ya lo dice.",
].join("\n");

export type PromptParts = {
  /** Resumen general del CRM (el más largo y el primero en recortarse). */
  summary: string;
  /** Registro abierto, ya armado por `buildPageRecordContext` (vacío si la pantalla no es de un registro). */
  record: string;
  /** Marca mencionada y coincidencias con las palabras del mensaje. */
  relevant: string;
  /** «Contexto de página actual»: la etiqueta de la pantalla. */
  pageSection: string;
  /** Cifras exactas y gráficos (assistant-datasets.ts). Va aparte: el recorte del resumen no puede dejarlas a medias. */
  figures?: string;
  /** Instrucciones de acciones. */
  actions: string;
};

export function assembleSystemPrompt({ summary, record, relevant, pageSection, figures = "", actions }: PromptParts): string {
  const rec = clean(record).trim().slice(0, RECORD_BUDGET);
  const rel = clean(relevant).slice(0, RELEVANT_BUDGET);
  const summaryBudget = Math.max(MIN_SUMMARY, CONTEXT_BUDGET - rel.length - (rec ? Math.min(rec.length, RECORD_BUDGET) : 0));
  const sum = clean(summary).slice(0, summaryBudget);

  return [rec ? `${REFERENCE_RULES}\n${rec}` : "", sum, clean(figures).trim(), rel.trim(), pageSection.trim(), actions]
    .filter(Boolean)
    .join("\n\n");
}
