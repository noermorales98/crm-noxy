// Lo que viaja entre el servidor y la pantalla del chat, y qué se dice mientras tanto. Puro: sin red, sin base y sin React.
import { agentById } from "./ai-agents.ts";
import { canSeeDataset, DATASETS, parseChartBlock, type DatasetId, type Viewer } from "./assistant-datasets.ts";
import { templateByPrompt } from "./assistant-templates.ts";

// ── Gráficos que una plantilla promete ───────────────────────────────────────

/**
 * Los gráficos de una plantilla los pone el CRM, no el modelo: antes dependían de que el modelo se acordara de escribir
 * el bloque y «Cómo van las ventas» llegaba sin ninguno. Respeta los permisos y, con un agente, su área.
 */
export function promisedCharts(question: string, viewer: Viewer, agentId: unknown): DatasetId[] {
  const sections = agentById(agentId)?.secciones;
  return (templateByPrompt(question)?.charts ?? []).filter((id) => canSeeDataset(id, viewer) && (!sections || sections.includes(DATASETS[id].section)));
}

export const chartBlocks = (ids: readonly DatasetId[]): string => ids.map((id) => `\`\`\`chart\n{"dataset":"${id}"}\n\`\`\`\n\n`).join("");

/** Lo que se le dice al modelo cuando los gráficos ya están puestos. */
export function promisedChartsPrompt(ids: readonly DatasetId[]): string {
  if (!ids.length) return "";
  return [
    "=== GRÁFICOS YA PUESTOS ===",
    `La persona ya ve encima de tu respuesta: ${ids.map((id) => `«${DATASETS[id].title}» (${id})`).join(" y ")}, con todos sus números.`,
    "No escribas bloques `chart` de esas series y no copies sus números en una lista ni en una tabla. Escribe solo lo que significan: la conclusión, qué cambió y qué conviene hacer.",
  ].join("\n");
}

const CHART_FENCE = /```chart[^\n]*\n([\s\S]*?)(?:```|$)\n*/g;

/** El mismo gráfico solo se ve una vez por respuesta, aunque el modelo lo repita. */
export function dropRepeatedCharts(content: string): string {
  if (!content.includes("```chart")) return content;
  const seen = new Set<DatasetId>();
  return content.replace(CHART_FENCE, (block, raw: string) => {
    const id = parseChartBlock(raw)?.dataset;
    if (!id) return block;
    if (seen.has(id)) return "";
    seen.add(id);
    return block;
  });
}

/** La respuesta sin sus gráficos: para copiar y para saber si el modelo ya escribió algo. */
export const withoutCharts = (content: string): string => content.replace(CHART_FENCE, "");

// ── Señales dentro del texto que llega ───────────────────────────────────────
// ESC + una letra; el modelo nunca escribe ESC. Letras de cuenta (P, S, F, G), E = lo que sigue es un aviso, Z = terminó.

const ESC = "\x1b";
export const ANSWER_DONE = `${ESC}Z`;
export const answerProblem = (message: string): string => `${ESC}E${message}`;

export type AnswerChunk = { text: string; account?: string };

/** Separa el texto de las señales aunque una señal llegue partida entre dos trozos. */
export function createAnswerReader() {
  let pending = "";
  let problem: string | null = null;
  let done = false;
  return {
    push(chunk: string): AnswerChunk {
      let rest = pending + chunk;
      pending = "";
      const out: AnswerChunk = { text: "" };
      while (rest) {
        const at = rest.indexOf(ESC);
        const before = at < 0 ? rest : rest.slice(0, at);
        if (problem === null) out.text += before;
        else problem += before;
        if (at < 0) break;
        const signal = rest[at + 1];
        if (signal === undefined) {
          pending = ESC;
          break;
        }
        rest = rest.slice(at + 2);
        if (signal === "E") problem = "";
        else if (signal === "Z") done = true;
        else out.account = signal;
      }
      return out;
    },
    /** El aviso del servidor, o null. */
    problem: () => problem,
    /** El servidor llegó al final: sin esto, la respuesta se cortó por el camino. */
    done: () => done,
  };
}

// ── Avisos en palabras de la persona ─────────────────────────────────────────

/** Por qué no contestó el proveedor de IA y qué hacer. El detalle técnico se queda en el registro del servidor. */
export function providerProblem(status: number, provider: string, waitSeconds?: number): string {
  if (status === 401 || status === 403) return `${provider} no aceptó la clave de la cuenta. Revísala en Ajustes › Modelos de IA o prueba con otro modelo.`;
  if (status === 402) return `La cuenta de ${provider} no tiene crédito. Recárgala o prueba con otro modelo.`;
  if (status === 404 || status === 410) return "Ese modelo ya no está disponible. Prueba con otro.";
  if (status === 408) return "El modelo tardó demasiado en contestar. Inténtalo de nuevo o prueba con otro.";
  if (status === 429) {
    const wait = waitSeconds && waitSeconds > 0 && waitSeconds < 3600 ? (waitSeconds < 60 ? `Espera ${Math.ceil(waitSeconds)} segundos` : `Espera ${Math.ceil(waitSeconds / 60)} min`) : "Espera un momento";
    return `${provider} llegó a su límite de uso. ${wait} o prueba con otro modelo.`;
  }
  if (status >= 500) return `${provider} está fallando ahora. Inténtalo de nuevo o prueba con otro modelo.`;
  return "El modelo no pudo contestar. Inténtalo de nuevo o prueba con otro.";
}

/** Por qué el CRM no aceptó la pregunta. Sin estado = no hubo conexión. */
export function requestProblem(status?: number): string {
  if (!status) return "No se pudo conectar. Revisa tu internet e inténtalo de nuevo.";
  if (status === 401) return "Tu sesión terminó. Vuelve a entrar y repite la pregunta.";
  if (status === 403) return "No tienes permiso para usar el asistente. Pídeselo a quien administra tu equipo.";
  if (status === 404) return "Este chat ya no existe. Empieza uno nuevo.";
  return "No se pudo preparar la respuesta. Inténtalo de nuevo o prueba con otro modelo.";
}

export const PROBLEM = {
  cut: "La respuesta se cortó antes de terminar.",
  silent: "El modelo dejó de contestar. Inténtalo de nuevo o prueba con otro.",
  empty: "El modelo no escribió nada. Inténtalo de nuevo o prueba con otro.",
  tooLong: "El modelo llegó a su límite de texto. Escribe «sigue» para que continúe.",
  notSaved: "Esta respuesta no se guardó. Cópiala si la necesitas.",
  stopped: "Detuviste la respuesta.",
  pending: "Esta pregunta se está contestando. La respuesta aparecerá aquí sola.",
  unanswered: "Esta pregunta se quedó sin respuesta.",
} as const;

/** Una pregunta sin respuesta más reciente que esto puede seguir contestándose en otra pantalla (la burbuja, otra pestaña). */
const STILL_ANSWERING_MS = 120_000;

export function mayStillBeAnswered(askedAt: string, now: number): boolean {
  return now - new Date(askedAt).getTime() < STILL_ANSWERING_MS;
}

/** Avisos de una respuesta que sirve tal cual y ya quedó escrita: no se da por fallida. */
export const isSoftProblem = (text: string): boolean => text === PROBLEM.tooLong || text === PROBLEM.notSaved;

// ── Qué se dice mientras se espera ───────────────────────────────────────────

/** Una respuesta normal empieza antes; a partir de aquí se avisa. */
export const SLOW_MS = 15_000;
export const STUCK_MS = 40_000;

/**
 * Solo lo que la pantalla sabe de verdad: si el modelo ya aceptó la pregunta (`connected`) y cuánto lleva. Nada de frases
 * que rotan: parecen avance y no lo son.
 */
export function waitingStatus({ elapsedMs, connected, opening }: { elapsedMs: number; connected: boolean; opening?: string }): { text: string; hint?: string } {
  if (elapsedMs >= STUCK_MS) return { text: "El modelo sigue sin contestar", hint: "Puedes detenerlo y probar con otro modelo." };
  if (elapsedMs >= SLOW_MS) return { text: "Está tardando más de lo normal", hint: "Puedes esperar o detenerlo." };
  if (connected) return { text: "Preparando la respuesta" };
  if (elapsedMs < 3_000) return { text: (opening ?? "Leyendo tus datos").replace(/…$/, "") };
  return { text: "Esperando al modelo" };
}
