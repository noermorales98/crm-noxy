export type KbDocFields = {
  title: string;
  emoji: string;
  iconColor: string | null;
  iconBg: string | null;
  content: string;
  markdownTheme: string;
  isPublished: boolean;
};

export type KbDraft = KbDocFields & {
  savedAt: number;
  serverUpdatedAt: string;
  /** Huella del texto del servidor sobre el que se escribió. Los borradores antiguos no la tienen. */
  baseVersion?: string;
};

function draftKey(pageId: string) {
  return `kb_draft_${pageId}`;
}

export function loadKbDraft(pageId: string): KbDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(draftKey(pageId));
    if (!raw) return null;
    return JSON.parse(raw) as KbDraft;
  } catch {
    return null;
  }
}

/** Devuelve si de verdad se guardó: sin espacio o en modo privado puede fallar, y entonces no se puede prometer. */
export function saveKbDraft(pageId: string, draft: KbDraft): boolean {
  if (typeof window === "undefined") return false;
  try {
    localStorage.setItem(draftKey(pageId), JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearKbDraft(pageId: string) {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(draftKey(pageId));
  } catch {
    // ignore
  }
}

/**
 * Un borrador antiguo que espera respuesta se aparta aquí. Así lo que se escribe mientras tanto
 * conserva su propia copia y ninguno pisa al otro.
 */
const oldDraftId = (pageId: string) => `${pageId}_old`;
export const loadOldKbDraft = (pageId: string) => loadKbDraft(oldDraftId(pageId));
export const saveOldKbDraft = (pageId: string, draft: KbDraft) => saveKbDraft(oldDraftId(pageId), draft);
export const clearOldKbDraft = (pageId: string) => clearKbDraft(oldDraftId(pageId));

export function sameKbFields(a: KbDocFields, b: KbDocFields): boolean {
  return (
    a.title === b.title &&
    a.emoji === b.emoji &&
    a.iconColor === b.iconColor &&
    a.iconBg === b.iconBg &&
    a.content === b.content &&
    a.markdownTheme === b.markdownTheme &&
    a.isPublished === b.isPublished
  );
}

/**
 * Qué hacer con el borrador de este equipo al abrir la página:
 * - `discard`: dice lo mismo que el servidor; sobra.
 * - `restore`: se escribió sobre el texto que hay ahora; es trabajo sin guardar y se recupera.
 * - `ask`: el texto del servidor cambió después; nunca se pisa sin preguntar.
 */
export function draftDecision(
  draft: KbDraft,
  server: KbDocFields & { version: string; updatedAt: string | undefined },
): "discard" | "restore" | "ask" {
  if (sameKbFields(draft, server)) return "discard";
  if (draft.baseVersion) return draft.baseVersion === server.version ? "restore" : "ask";
  return draft.serverUpdatedAt === server.updatedAt ? "restore" : "ask";
}
