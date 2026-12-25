import type { KbSuggestion, KbSuggestionType } from "@prisma/client";
import { LOST_ANCHOR, buildMarkdownIndex, indexAtOffset, locateText } from "./kb-markdown-index.ts";
import { insertVisible, replaceVisible, type TextEdit } from "./kb-markdown-edit.ts";

const REASONS = {
  missing: "El texto al que se refería ya no está igual en el documento",
  ambiguous: "El documento cambió y ese texto aparece varias veces",
  shape: "Ese cambio rompería el formato. Elige un trozo más corto, o explícalo con una nota",
  heavy: "El documento es demasiado largo para situar el cambio. Explícalo con una nota",
};

type EditFields = Pick<KbSuggestion, "type" | "startOffset" | "selectedText" | "suggestedText">;

/** `turn`: empieza línea nueva respecto a la palabra anterior. */
type Word = { text: string; start: number; end: number; turn: boolean };
function words(text: string): Word[] {
  let last = 0;
  return [...text.matchAll(/\S+/g)].map((match, i) => {
    const word = { text: match[0], start: match.index, end: match.index + match[0].length, turn: i > 0 && text.slice(last, match.index).includes("\n") };
    last = word.end;
    return word;
  });
}

type Hunk = { a: number; aEnd: number; b: number; bEnd: number };
const MAX_HUNKS = 12;

/** Grupos de palabras que cambian. Lo demás no se toca: conserva su negrita, sus enlaces y sus puntos de lista. */
function changedWords(before: Word[], after: Word[]): Hunk[] {
  const same = (i: number, j: number) => before[i].text === after[j].text && before[i].turn === after[j].turn;
  let head = 0;
  while (head < before.length && head < after.length && same(head, head)) head++;
  let tail = 0;
  while (tail < before.length - head && tail < after.length - head && same(before.length - 1 - tail, after.length - 1 - tail)) tail++;
  const n = before.length - head - tail;
  const m = after.length - head - tail;
  if (n === 0 && m === 0) return [];
  const single = [{ a: head, aEnd: head + n, b: head, bEnd: head + m }];
  if (n * m > 1_000_000) return single;

  // Subsecuencia común más larga de la parte central.
  const table = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) table[i][j] = same(head + i, head + j) ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  const hunks: Hunk[] = [];
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && same(head + i, head + j)) {
      i++;
      j++;
      continue;
    }
    const hunk = { a: head + i, aEnd: 0, b: head + j, bEnd: 0 };
    while ((i < n || j < m) && !(i < n && j < m && same(head + i, head + j))) {
      if (j >= m || (i < n && table[i + 1][j] >= table[i][j + 1])) i++;
      else j++;
    }
    hunks.push({ ...hunk, aEnd: head + i, bEnd: head + j });
  }
  return hunks.length > MAX_HUNKS ? single : hunks;
}

type Applied = { ok: true; content: string; edits: TextEdit[] } | { ok: false; reason: string };

/** El texto con la sugerencia puesta. `edits` va en el orden en que se hicieron: cada uno cuenta sobre el anterior. */
export function applySuggestionToContent(content: string, suggestion: EditFields): Applied {
  // Una nota no cambia el texto: se puede resolver aunque ya no se sepa a qué parte se refería.
  if (suggestion.type === "COMMENT") return { ok: true, content, edits: [] };

  if (suggestion.type === "INSERT") {
    const at = suggestion.startOffset;
    if (at === null || at < 0 || at > content.length) return { ok: false, reason: REASONS.missing };
    const text = suggestion.suggestedText ?? "";
    return { ok: true, content: content.slice(0, at) + text + content.slice(at), edits: [{ start: at, end: at, delta: text.length }] };
  }

  const selected = suggestion.selectedText?.trim() ?? "";
  if (!selected) return { ok: false, reason: REASONS.missing };
  let index = buildMarkdownIndex(content);
  if (!index) return { ok: false, reason: REASONS.heavy };
  const found = locateText(index, selected, suggestion.startOffset);
  if (!found.ok) return { ok: false, reason: REASONS[found.reason] };

  const suggested = suggestion.type === "DELETE" ? "" : (suggestion.suggestedText ?? "").trim();
  const before = words(selected);
  const after = words(suggested);
  // Letra en la que empieza cada palabra elegida.
  const letters = [found.from];
  for (const word of before) letters.push(letters[letters.length - 1] + word.text.length);

  const edits: TextEdit[] = [];
  let next = content;
  // De atrás adelante: lo que falta por cambiar sigue en su sitio.
  for (const hunk of changedWords(before, after).reverse()) {
    let { a, b } = hunk;
    const { aEnd, bEnd } = hunk;
    // Unir dos líneas afecta también a la palabra de antes.
    if (aEnd > a && bEnd > b && before[a].turn && !after[b].turn && a > 0 && b > 0) {
      a--;
      b--;
    }
    const added = bEnd > b ? suggested.slice(after[b].start, after[bEnd - 1].end) : "";
    const gap = (at: number) => (after[at]?.turn ? suggested.slice(after[at - 1].end, after[at].start).replace(/[^\n]/g, "") : " ");
    let done;
    if (aEnd > a) {
      const newLine = added && after[b].turn && !before[a].turn && a > 0 ? gap(b) : "";
      done = replaceVisible(next, index, letters[a], letters[aEnd], newLine + added);
    } else if (a > 0) done = insertVisible(next, index, letters[a], gap(b) + added, false);
    else done = insertVisible(next, index, letters[0], added + gap(bEnd), true);
    if (!done) return { ok: false, reason: REASONS.shape };
    next = done.content;
    index = done.index;
    edits.push(done.edit);
  }
  return { ok: true, content: next, edits };
}

export type Anchor = { startOffset: number | null; endOffset: number | null };

/** Mueve la posición de una sugerencia pendiente tras un cambio en el texto; si el cambio la toca, la da por perdida. */
export function shiftAnchor(anchor: Anchor, edits: readonly TextEdit[]): Anchor {
  let { startOffset: start, endOffset: end } = anchor;
  if (start === null || start < 0) return anchor;
  end = Math.max(end ?? start, start);
  for (const edit of edits) {
    if (start >= edit.end) {
      start += edit.delta;
      end += edit.delta;
    } else if (end > edit.start) return { startOffset: LOST_ANCHOR, endOffset: LOST_ANCHOR };
  }
  return { startOffset: start, endOffset: end };
}

/** Parte distinta entre dos textos: lo que comparten al principio y al final no cuenta. */
function changedSpan(before: string, after: string): TextEdit {
  const shortest = Math.min(before.length, after.length);
  let start = 0;
  while (start < shortest && before[start] === after[start]) start++;
  let tail = 0;
  while (tail < shortest - start && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
  return { start, end: before.length - tail, delta: after.length - before.length };
}

/**
 * Posiciones de las sugerencias pendientes cuando alguien guarda otro texto. Si lo cambiado las toca, se compara lo
 * que se lee: poner en negrita la frase, por ejemplo, no la cambia.
 */
export function rebaseAnchors<T extends Anchor>(before: string, after: string, anchors: readonly T[]): Array<T & Anchor> {
  if (before === after) return [...anchors];
  const span = changedSpan(before, after);
  let views: { old: ReturnType<typeof buildMarkdownIndex>; now: ReturnType<typeof buildMarkdownIndex> } | null = null;
  return anchors.map((anchor) => {
    const moved = shiftAnchor(anchor, [span]);
    if (moved.startOffset !== LOST_ANCHOR || anchor.startOffset === LOST_ANCHOR || anchor.startOffset === null) return { ...anchor, ...moved };
    views ??= { old: buildMarkdownIndex(before), now: buildMarkdownIndex(after) };
    const { old, now } = views;
    if (!old || !now) return { ...anchor, ...moved };
    const seen = { startOffset: indexAtOffset(old, anchor.startOffset), endOffset: indexAtOffset(old, anchor.endOffset ?? anchor.startOffset) };
    const kept = shiftAnchor(seen, [changedSpan(old.chars, now.chars)]);
    if (kept.startOffset === null || kept.endOffset === null || kept.startOffset < 0 || kept.endOffset <= kept.startOffset) return { ...anchor, ...moved };
    return { ...anchor, startOffset: now.start[kept.startOffset], endOffset: now.end[kept.endOffset - 1] };
  });
}

export type CreateSuggestionInput = { type: KbSuggestionType; selectedText: string | null; suggestedText: string | null; startOffset: number | null };

/** Dónde queda anclada una sugerencia nueva, con el texto que hay ahora en el servidor. */
export function anchorSuggestion(content: string, input: CreateSuggestionInput): ({ ok: true } & Anchor) | { ok: false; reason: string } {
  const result = applySuggestionToContent(content, input);
  if (!result.ok) return result;
  if (input.type === "INSERT") return { ok: true, startOffset: input.startOffset, endOffset: input.startOffset };
  const index = input.selectedText?.trim() ? buildMarkdownIndex(content) : null;
  const found = index && input.selectedText ? locateText(index, input.selectedText, input.startOffset) : null;
  // Una nota sin sitio claro se guarda igual, sin ancla.
  if (!index || !found?.ok) return { ok: true, startOffset: null, endOffset: null };
  return { ok: true, startOffset: index.start[found.from], endOffset: index.end[found.to - 1] };
}

/** Lo que cabe en la base de datos, contado en bytes. */
export const isTooLong = (value: unknown) => typeof value === "string" && new TextEncoder().encode(value).length > 60_000;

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
