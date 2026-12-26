export interface AiConversation {
  id: string;
  title: string;
  updatedAt: string;
  /** Agente del equipo guardado en la base; null o ausente = asistente general (o chat anterior a la columna). */
  agentId?: string | null;
}

export type AssistantConversationListStatus = "loading" | "ready" | "refreshing" | "error";

export interface AssistantConversationListState {
  status: AssistantConversationListStatus;
  conversations: AiConversation[];
  hasSnapshot: boolean;
}

export type AssistantConversationListAction =
  | { type: "request" }
  | { type: "success"; conversations: AiConversation[] }
  | { type: "error" };

export const INITIAL_ASSISTANT_CONVERSATION_LIST_STATE: AssistantConversationListState = {
  status: "loading",
  conversations: [],
  hasSnapshot: false,
};

export function assistantConversationListReducer(
  state: AssistantConversationListState,
  action: AssistantConversationListAction,
): AssistantConversationListState {
  if (action.type === "request") {
    return {
      status: state.hasSnapshot ? "refreshing" : "loading",
      conversations: state.conversations,
      hasSnapshot: state.hasSnapshot,
    };
  }
  if (action.type === "success") {
    return { status: "ready", conversations: action.conversations, hasSnapshot: true };
  }
  return {
    status: "error",
    conversations: state.conversations,
    hasSnapshot: state.hasSnapshot,
  };
}

export type ConversationDayGroup = { label: string; conversations: AiConversation[] };

const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

/**
 * Agrupa el historial por día local, en el orden recibido (más reciente primero): Hoy, Ayer, Últimos 7 días y después
 * por mes («Noviembre», «Diciembre 2025»). Los grupos vacíos no se devuelven.
 */
export function groupConversationsByDay(conversations: readonly AiConversation[], now: Date = new Date()): ConversationDayGroup[] {
  const startOf = (daysAgo: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo).getTime();
  const [today, yesterday, week] = [startOf(0), startOf(1), startOf(7)];
  const labelOf = (iso: string) => {
    const at = new Date(iso);
    const t = at.getTime();
    if (Number.isNaN(t)) return "Sin fecha";
    if (t >= today) return "Hoy";
    if (t >= yesterday) return "Ayer";
    if (t >= week) return "Últimos 7 días";
    return `${MONTHS[at.getMonth()]}${at.getFullYear() === now.getFullYear() ? "" : ` ${at.getFullYear()}`}`;
  };
  const buckets = new Map<string, AiConversation[]>();
  for (const c of conversations) {
    const label = labelOf(c.updatedAt);
    buckets.set(label, [...(buckets.get(label) ?? []), c]);
  }
  return [...buckets].map(([label, list]) => ({ label, conversations: list }));
}

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * Chats que coinciden con lo escrito: todas las palabras en el título o en el agente («luna», «ventas»), más los que el
 * servidor encontró por su contenido.
 */
export function filterConversations(conversations: readonly AiConversation[], query: string, agentText: (c: AiConversation) => string, contentIds: readonly string[] = []): AiConversation[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [...conversations];
  const byContent = new Set(contentIds);
  return conversations.filter((c) => {
    const hay = norm(`${c.title} ${agentText(c)}`);
    return byContent.has(c.id) || words.every((w) => hay.includes(w));
  });
}

/** Chats con el mismo nombre: llevan su fecha a la derecha. Los demás no, para no llenar la barra de datos. */
export function repeatedTitles(conversations: readonly AiConversation[]): Set<string> {
  const seen = new Map<string, string[]>();
  for (const c of conversations) seen.set(norm(c.title.trim()), [...(seen.get(norm(c.title.trim())) ?? []), c.id]);
  return new Set([...seen.values()].filter((ids) => ids.length > 1).flat());
}

/** «14:32» si es de hoy; si no, «12 dic». */
export function shortWhen(iso: string, now: Date = new Date()): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return "";
  return at.toDateString() === now.toDateString() ? `${at.getHours()}:${String(at.getMinutes()).padStart(2, "0")}` : `${at.getDate()} ${MONTHS[at.getMonth()].slice(0, 3).toLowerCase()}`;
}

/** Las programaciones dejan sus chats con «⏰» delante: se quita del nombre y se enseña como icono. */
export function scheduledTitle(title: string): { scheduled: boolean; title: string } {
  const m = /^⏰\s*/u.exec(title);
  return m ? { scheduled: true, title: title.slice(m[0].length) } : { scheduled: false, title };
}

/** Separa los chats fijados (en el orden en que se recibieron) del resto. Los ids fijados que ya no existen se ignoran. */
export function splitPinned(conversations: readonly AiConversation[], pinnedIds: readonly string[]): { pinned: AiConversation[]; rest: AiConversation[] } {
  const pinnedSet = new Set(pinnedIds);
  return {
    pinned: conversations.filter((c) => pinnedSet.has(c.id)),
    rest: conversations.filter((c) => !pinnedSet.has(c.id)),
  };
}
