import type { KbSuggestion, KbSuggestionType } from "@prisma/client";
import { buildMarkdownIndex, compactText, locateText, replaceVisible, type MarkdownEdit, type MarkdownIndex } from "./kb-markdown-index.ts";

const REASONS = {
  missing: "Ese texto ya no está en el documento",
  ambiguous: "El documento cambió y ese texto aparece varias veces. Haz el cambio a mano en el sitio correcto",
  shape: "Elige texto de una sola celda o de un solo bloque de código",
};

type EditFields = Pick<KbSuggestion, "type" | "startOffset" | "selectedText" | "suggestedText">;

type Word = { text: string; start: number; end: number };
const words = (text: string): Word[] => [...text.matchAll(/\S+/g)].map((match) => ({ text: match[0], start: match.index, end: match.index + match[0].length }));

/**
 * Reduce un reemplazo a las palabras que cambian de verdad: lo que queda igual conserva su negrita, sus enlaces y
 * sus puntos de lista. `from` y `to` cuentan letras sin espacios dentro del texto elegido.
 */
function changedPart(selected: string, suggested: string): { from: number; to: number; text: string } | null {
  const before = words(selected);
  const after = words(suggested);
  const whole = { from: 0, to: compactText(selected).length, text: suggested };
  let head = 0;
  while (head < before.length && head < after.length && before[head].text === after[head].text) head++;
  if (head === before.length && head === after.length) return selected === suggested ? null : whole;
  let tail = 0;
  while (tail < before.length - head && tail < after.length - head && before[before.length - 1 - tail].text === after[after.length - 1 - tail].text) tail++;
  // Solo se añade: se apoya en una palabra vecina para saber dónde.
  if (head + tail === before.length) {
    if (head > 0) head--;
    else tail--;
  }
  const size = (list: Word[]) => list.reduce((total, word) => total + word.text.length, 0);
  const from = size(before.slice(0, head));
  const added = after.slice(head, after.length - tail);
  return { from, to: from + size(before.slice(head, before.length - tail)), text: added.length ? suggested.slice(added[0].start, added[added.length - 1].end) : "" };
}

type Applied = { ok: true; content: string; edit: MarkdownEdit | null } | { ok: false; reason: string };

export function applySuggestionToContent(content: string, suggestion: EditFields, index?: MarkdownIndex): Applied {
  // Una nota no cambia el texto: se puede resolver aunque ya no se sepa a qué parte se refería.
  if (suggestion.type === "COMMENT") return { ok: true, content, edit: null };

  if (suggestion.type === "INSERT") {
    const at = suggestion.startOffset;
    if (at === null || at < 0 || at > content.length) return { ok: false, reason: REASONS.missing };
    const text = suggestion.suggestedText ?? "";
    const next = content.slice(0, at) + text + content.slice(at);
    return { ok: true, content: next, edit: { content: next, start: at, end: at, delta: text.length } };
  }

  const selected = suggestion.selectedText?.trim() ?? "";
  if (!selected) return { ok: false, reason: REASONS.missing };
  const map = index ?? buildMarkdownIndex(content);
  const found = locateText(map, selected, suggestion.startOffset);
  if (!found.ok) return { ok: false, reason: REASONS[found.reason] };

  const part = suggestion.type === "DELETE" ? { from: 0, to: found.to - found.from, text: "" } : changedPart(selected, (suggestion.suggestedText ?? "").trim());
  if (!part) return { ok: true, content, edit: null };
  const edit = replaceVisible(content, map, found.from + part.from, found.from + part.to, part.text);
  return edit ? { ok: true, content: edit.content, edit } : { ok: false, reason: REASONS.shape };
}

/** Por qué no se puede cambiar o quitar ese trozo; `null` si se puede. */
export function suggestionChangeProblem(content: string, selectedText: string | null, startOffset: number | null): string | null {
  const result = applySuggestionToContent(content, { type: "DELETE", selectedText, startOffset, suggestedText: null });
  return result.ok ? null : result.reason;
}

export type CreateSuggestionInput = { type: KbSuggestionType; selectedText: string | null; suggestedText: string | null; startOffset: number | null };

/** Dónde queda anclada una sugerencia nueva, con el texto que hay ahora en el servidor. */
export function anchorSuggestion(
  content: string,
  input: CreateSuggestionInput,
): { ok: true; startOffset: number | null; endOffset: number | null } | { ok: false; reason: string } {
  if (input.type === "INSERT") {
    const result = applySuggestionToContent(content, input);
    return result.ok ? { ok: true, startOffset: input.startOffset, endOffset: input.startOffset } : result;
  }
  const index = buildMarkdownIndex(content);
  if (input.type !== "COMMENT") {
    const result = applySuggestionToContent(content, input, index);
    if (!result.ok) return result;
  }
  const found = input.selectedText?.trim() ? locateText(index, input.selectedText, input.startOffset) : null;
  // Una nota sin sitio claro se guarda igual, sin ancla.
  if (!found?.ok) return { ok: true, startOffset: null, endOffset: null };
  return { ok: true, startOffset: index.start[found.from], endOffset: index.end[found.to - 1] };
}

export const GUEST_NAME_KEY = "kb-guest-name";
export const GUEST_EMAIL_KEY = "kb-guest-email";
export const COMMENTATOR_ONBOARDING_KEY = "kb-commentator-onboarding-seen-v2";

export function getStoredGuestIdentity(): { name: string | null; email: string } {
  if (typeof window === "undefined") {
    return { name: null, email: "" };
  }
  return {
    name: sessionStorage.getItem(GUEST_NAME_KEY),
    email: sessionStorage.getItem(GUEST_EMAIL_KEY) ?? "",
  };
}

export function setStoredGuestIdentity(name: string, email: string): void {
  if (typeof window === "undefined") return;
  sessionStorage.setItem(GUEST_NAME_KEY, name);
  sessionStorage.setItem(GUEST_EMAIL_KEY, email);
}
