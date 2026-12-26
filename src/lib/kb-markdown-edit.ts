import { buildMarkdownIndex, compactText, type MarkdownIndex } from "./kb-markdown-index.ts";

/** Trozo del Markdown que se tocó: lo de detrás se ha movido `delta` letras. */
export type TextEdit = { start: number; end: number; delta: number };
type Edited = { content: string; index: MarkdownIndex; edit: TextEdit };

type InlineSpans = MarkdownIndex["inline"];

const LINE_PREFIX = /^((?:[ \t]*>[ \t]?)*)([ \t]*)(?:([-*+]|\d{1,9}[.)])([ \t]+)(\[[ xX]\][ \t]+)?)?/;
const lineStartOf = (content: string, at: number) => content.lastIndexOf("\n", at - 1) + 1;

/** Quien sugiere escribe texto normal: un asterisco suyo tiene que verse, no poner cursiva. */
function escapeInline(text: string): string {
  return text
    .replace(/\\(?=[!-/:-@[-`{-~])/g, "\\\\")
    .replace(/[*`~[\]]/g, "\\$&")
    .replace(/(?<![\p{L}\p{N}])_|_(?![\p{L}\p{N}])/gu, "\\_")
    .replace(/<(?=[A-Za-z/!?])/g, "\\<")
    .replace(/&(?=#?[A-Za-z\d]+;)/g, "\\&");
}
function escapeLineStart(line: string): string {
  return line.replace(/^(#{1,6}(?=\s|$)|[-+](?=\s|$)|>|[-=]+(?=\s*$))/, "\\$1").replace(/^(\d{1,9})([.)])(?=\s|$)/, "$1\\$2");
}

/** Adapta el texto al sitio donde va: celda, título, lista, cita, código o párrafo. */
function fitText(content: string, index: MarkdownIndex, at: number, letter: number, text: string, around: InlineSpans): string {
  const inside = (span: { from: number; to: number }) => span.from <= letter && span.to > letter;
  if (index.blocks.some((block) => block.kind === "code" && inside(block))) return text;
  const oneLine = text.replace(/\s*\n\s*/g, " ");
  // Dentro de código en línea nada se interpreta; se entra solo si el código sigue ahí después del cambio.
  if (index.inline.some((span) => span.code && inside(span) && span.start < at)) return oneLine;
  if (index.blocks.some((block) => block.kind === "cell" && inside(block))) return escapeInline(oneLine).replace(/\|/g, "\\|");

  const lineStart = lineStartOf(content, at);
  const lineEnd = content.indexOf("\n", at);
  const line = content.slice(lineStart, lineEnd === -1 ? content.length : lineEnd);
  const [whole, quote, indent, marker, gap, task] = LINE_PREFIX.exec(line) as unknown as [string, string, string, string?, string?, string?];
  const starts = at - lineStart <= whole.length;
  if (index.blocks.some((block) => block.kind === "heading" && inside(block))) return escapeInline(oneLine);

  const lead = quote + indent;
  // Una negrita no puede seguir en otro punto o párrafo: se cierra y se vuelve a abrir.
  const open = around.map((span) => span.open).join("");
  const close = around.map((span) => span.close).reverse().join("");
  return text
    .split(/([ \t]*\n\s*)/)
    .map((part, i) => {
      if (i % 2 === 0) return i > 0 || starts ? escapeLineStart(escapeInline(part)) : escapeInline(part);
      // En una lista, cada línea nueva es otro punto.
      if (marker) return `${close}\n${lead}${marker}${gap}${task ? "[ ] " : ""}${open}`;
      return (part.match(/\n/g)?.length ?? 0) > 1 ? `${close}\n${quote.trimEnd()}\n${lead}${open}` : `  \n${lead}`;
    })
    .join("");
}

/** Da por bueno el cambio solo si en la pantalla se lee justo lo esperado. */
function finish(before: string, text: string, after: string, expected: string, edit: Omit<TextEdit, "delta">, oldLength: number): Edited | null {
  const content = before + text + after;
  const index = buildMarkdownIndex(content);
  if (!index || index.chars !== expected) return null;
  return { content, index, edit: { ...edit, delta: content.length - oldLength } };
}

/** Añade texto junto a una letra: detrás de la anterior o, con `ahead`, delante de la siguiente. Queda fuera de su negrita o enlace. */
export function insertVisible(content: string, index: MarkdownIndex, at: number, text: string, ahead: boolean): Edited | null {
  let position = ahead ? index.start[at] : index.end[at - 1];
  for (const span of index.inline) {
    if (ahead && span.from === at) position = Math.min(position, span.start);
    if (!ahead && span.to === at) position = Math.max(position, span.end);
  }
  const around = index.inline.filter((span) => span.from < at && span.to > at).sort((a, b) => a.start - b.start || b.end - a.end);
  const fitted = fitText(content, index, position, ahead ? at : at - 1, text, around);
  const expected = index.chars.slice(0, at) + compactText(text) + index.chars.slice(at);
  return finish(content.slice(0, position), fitted, content.slice(position), expected, { start: position, end: position }, content.length);
}

/**
 * Cambia o quita un trozo visible sin romper el formato: las marcas que quedan enteras dentro se van con él y las que
 * solo se tocan en parte se cierran o se vuelven a abrir. `null` si no se puede hacer limpiamente.
 */
export function replaceVisible(content: string, index: MarkdownIndex, from: number, to: number, text: string): Edited | null {
  if (to <= from) return null;
  let start = index.start[from];
  let end = index.end[to - 1];
  const cell = index.blocks.some((block) => block.kind === "cell" && block.from <= from && block.to >= to);
  for (const block of index.blocks) {
    if ((block.kind !== "table" && block.kind !== "code") || block.to <= from || block.from >= to) continue;
    if (block.kind === "table" ? cell : block.from <= from && block.to >= to) continue;
    if (block.from < from || block.to > to) return null;
    start = Math.min(start, block.start);
    end = Math.max(end, block.end);
  }

  // De fuera adentro: el orden en que se abren las marcas.
  const spans = [...index.inline].sort((a, b) => a.start - b.start || b.end - a.end);
  let reopen = "";
  let close = "";
  for (const span of spans) {
    if (span.from >= from && span.to <= to) {
      start = Math.min(start, span.start);
      end = Math.max(end, span.end);
    } else if (span.from > from && span.from < to) reopen += span.open;
    else if (span.to > from && span.to < to) close = span.close + close;
  }

  // Al quitar un párrafo, un título o un punto entero se va también su línea: no queda una viñeta vacía.
  if (!text && !cell) {
    const covered = index.blocks.filter((block) => ["item", "paragraph", "heading"].includes(block.kind) && block.from >= from && block.to <= to);
    const first = covered.filter((block) => block.from === from).map((block) => block.start);
    const last = covered.filter((block) => block.to === to).map((block) => block.end);
    if (first.length > 0 && last.length > 0) {
      const blockStart = Math.min(start, ...first);
      const lineStart = lineStartOf(content, blockStart);
      if (/^[\s>]*$/.test(content.slice(lineStart, blockStart))) {
        start = lineStart;
        end = Math.max(end, ...last);
        if (content.startsWith("\r\n", end)) end += 2;
        else if (content[end] === "\n") end += 1;
      }
    }
  }

  // Quien elige texto a los dos lados de un dibujo, o desde fuera de un recuadro, no ha pedido quitarlos.
  if (index.hidden.some((span) => span.start < end && span.end > start)) return null;

  const fitted = text && fitText(content, index, start, from, text, spans.filter((span) => span.from <= from && span.to >= to && span.to - span.from > to - from));
  let before = content.slice(0, start);
  let after = content.slice(end);
  if (close) {
    // Una marca no puede cerrarse tras un espacio: dejaría asteriscos a la vista.
    const kept = before.trimEnd();
    start = kept.length;
    before = kept + close + before.slice(kept.length);
  }
  if (reopen) {
    const kept = after.trimStart();
    end += after.length - kept.length;
    after = after.slice(0, after.length - kept.length) + reopen + kept;
  }
  if (!text) {
    // Lo mismo al quitar la última o la primera palabra de una negrita: el espacio que sobra sale fuera de ella.
    const closing = Math.max(0, ...index.inline.filter((span) => span.to === to && span.from < from).map((span) => span.end));
    const opening = Math.min(content.length, ...index.inline.filter((span) => span.from === from && span.to > to).map((span) => span.start));
    if (closing > 0 && !close) {
      const kept = before.replace(/[ \t]+$/, "");
      const rest = content.slice(closing);
      before = kept;
      after = content.slice(end, closing) + (start > kept.length && !/^(?:[\s.,;:!?)]|$)/.test(rest) ? " " : "") + rest;
      start = kept.length;
      end = closing;
    } else if (opening < content.length && !reopen) {
      const kept = after.replace(/^[ \t]+/, "");
      const lead = content.slice(0, opening);
      before = lead + (kept.length < after.length && !/(?:^|\s)$/.test(lead) ? " " : "") + content.slice(opening, start);
      end += after.length - kept.length;
      after = kept;
      start = opening;
    } else if (after.startsWith(" ") && (!before || /\s$/.test(before))) {
      after = after.slice(1);
      end += 1;
    } else if (/^(?:[.,;:!?)]|\r?\n|$)/.test(after)) {
      // Ni un espacio suelto antes de un punto o al final de la línea (la viñeta sí conserva el suyo).
      const lineStart = lineStartOf(before, before.length);
      const kept = before.replace(/[ \t]+$/, "");
      if (kept.length > lineStart && (LINE_PREFIX.exec(before.slice(lineStart))?.[0].length ?? 0) < before.length - lineStart) {
        before = kept;
        start = kept.length;
      }
    }
  }
  return finish(before, fitted, after, index.chars.slice(0, from) + compactText(text) + index.chars.slice(to), { start, end }, content.length);
}
