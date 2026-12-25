import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";

/**
 * Une lo que se ve de una página con su texto Markdown. Los espacios no cuentan: la pantalla y el Markdown los
 * escriben distinto. Así una selección se encuentra aunque cruce negritas, enlaces, puntos de una lista o párrafos.
 */
type Span = { start: number; end: number; from: number; to: number };
type InlineSpan = Span & { open: string; close: string };
type BlockSpan = Span & { kind: "table" | "cell" | "code" };

export type MarkdownIndex = {
  /** Letras visibles, en orden y sin espacios. */
  chars: string;
  /** Dónde empieza y acaba en el Markdown cada letra de `chars`. */
  start: number[];
  end: number[];
  inline: InlineSpan[];
  blocks: BlockSpan[];
};

type MdNode = {
  type: string;
  value?: string;
  children?: MdNode[];
  position?: { start: { offset?: number }; end: { offset?: number } };
};

const INLINE = new Set(["strong", "emphasis", "delete", "link", "linkReference"]);
const BLOCK: Record<string, BlockSpan["kind"]> = { table: "table", tableCell: "cell", code: "code" };
const ENTITY = /^&(?:#\d{1,7}|#[xX][\da-fA-F]{1,6}|[A-Za-z][A-Za-z\d]{1,31});/;

export const compactText = (text: string) => text.replace(/\s+/g, "");

const parser = unified().use(remarkParse).use(remarkGfm);

export function buildMarkdownIndex(content: string): MarkdownIndex {
  const index: MarkdownIndex = { chars: "", start: [], end: [], inline: [], blocks: [] };
  const chars: string[] = [];
  const push = (char: string, start: number, end: number) => {
    if (/\s/.test(char)) return;
    chars.push(char);
    index.start.push(start);
    index.end.push(end);
  };

  /** Recorre a la vez el valor visible y su Markdown, que puede llevar escapes, entidades o marcas de cita. */
  const pushValue = (value: string, start: number, end: number, literal: boolean) => {
    if (content.slice(start, end) === value) {
      for (let i = 0; i < value.length; i++) push(value[i], start + i, start + i + 1);
      return;
    }
    let at = start;
    for (let i = 0; i < value.length; i++) {
      const char = value[i];
      if (/\s/.test(char)) continue;
      while (at < end) {
        if (!literal) {
          if (content[at] === "\\" && content[at + 1] === char) {
            push(char, at, at + 2);
            at += 2;
            break;
          }
          const entity = content[at] === "&" ? ENTITY.exec(content.slice(at, at + 40))?.[0] : undefined;
          // «&» escrito tal cual no es una entidad: solo si el valor no sigue igual que el Markdown.
          if (entity && !value.startsWith(entity, i)) {
            push(char, at, at + entity.length);
            const wide = (char.codePointAt(0) ?? 0) >= 0xd800 && (char.codePointAt(0) ?? 0) <= 0xdbff;
            if (wide && i + 1 < value.length) push(value[++i], at, at + entity.length);
            at += entity.length;
            break;
          }
        }
        if (content[at] === char) {
          push(char, at, at + 1);
          at++;
          break;
        }
        at++;
      }
    }
  };

  const visit = (node: MdNode, parentStart: number, parentEnd: number) => {
    const start = node.position?.start.offset ?? parentStart;
    const end = node.position?.end.offset ?? parentEnd;
    const from = chars.length;

    if (node.type === "text" || node.type === "html") {
      pushValue(node.value ?? "", start, end, node.type === "html");
      return;
    }
    if (node.type === "inlineCode") {
      // `icon:Nombre` se pinta como dibujo: no deja letras en la pantalla.
      if (/^icon:[A-Za-z0-9]+$/.test(node.value ?? "")) return;
      const ticks = /^`+/.exec(content.slice(start, end))?.[0].length ?? 0;
      pushValue(node.value ?? "", start + ticks, end - ticks, true);
      if (chars.length > from) index.inline.push({ start, end, from, to: chars.length, open: content.slice(start, start + ticks), close: content.slice(end - ticks, end) });
      return;
    }
    if (node.type === "code") {
      const fenced = /^[`~]/.test(content.slice(start, end));
      const firstLine = content.indexOf("\n", start);
      pushValue(node.value ?? "", fenced && firstLine !== -1 && firstLine < end ? firstLine + 1 : start, end, true);
    }
    for (const child of node.children ?? []) visit(child, start, end);
    if (chars.length === from) return;

    if (INLINE.has(node.type) && node.children?.length) {
      const inside = node.children[0].position?.start.offset ?? start;
      const after = node.children[node.children.length - 1].position?.end.offset ?? end;
      index.inline.push({ start, end, from, to: chars.length, open: content.slice(start, inside), close: content.slice(after, end) });
    }
    const kind = BLOCK[node.type];
    if (kind) index.blocks.push({ kind, start, end, from, to: chars.length });
  };

  visit(parser.parse(content) as MdNode, 0, content.length);
  index.chars = chars.join("");
  return index;
}

/** Posición en `chars` de la primera letra que empieza en ese punto del Markdown o después. */
export function indexAtOffset(index: MarkdownIndex, offset: number): number {
  let low = 0;
  let high = index.start.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (index.start[middle] < offset) low = middle + 1;
    else high = middle;
  }
  return low;
}

export function findAll(chars: string, needle: string): number[] {
  const found: number[] = [];
  if (!needle) return found;
  for (let at = chars.indexOf(needle); at !== -1; at = chars.indexOf(needle, at + 1)) found.push(at);
  return found;
}

export const nearest = (positions: number[], hint: number) =>
  positions.reduce((best, position) => (Math.abs(position - hint) < Math.abs(best - hint) ? position : best));

const isWord = (char: string | undefined) => char !== undefined && /[\p{L}\p{N}_]/u.test(char);

/** Falso si el corte parte una palabra por la mitad. */
function wordEdge(index: MarkdownIndex, at: number): boolean {
  if (at <= 0 || at >= index.chars.length) return true;
  return !(isWord(index.chars[at - 1]) && isWord(index.chars[at]) && index.end[at - 1] === index.start[at]);
}

export type Located = { ok: true; from: number; to: number } | { ok: false; reason: "missing" | "ambiguous" };

/**
 * Encuentra el texto elegido. Si sigue donde estaba, es ese. Si se movió, solo vale cuando es el único igual:
 * con varios no se adivina, porque el cambio caería en otra frase.
 */
export function locateText(index: MarkdownIndex, text: string, startOffset?: number | null): Located {
  const needle = compactText(text);
  const all = findAll(index.chars, needle);
  if (all.length === 0) return { ok: false, reason: "missing" };
  if (startOffset != null) {
    const exact = indexAtOffset(index, startOffset);
    if (all.includes(exact)) return { ok: true, from: exact, to: exact + needle.length };
  }
  const whole = all.filter((at) => wordEdge(index, at) && wordEdge(index, at + needle.length));
  if (whole.length === 0) return { ok: false, reason: "missing" };
  if (whole.length > 1) return { ok: false, reason: "ambiguous" };
  return { ok: true, from: whole[0], to: whole[0] + needle.length };
}

export type MarkdownEdit = { content: string; start: number; end: number; delta: number };

/**
 * Cambia un trozo visible sin romper el formato: las marcas que quedan enteras dentro se quitan con él y las que
 * solo se tocan en parte se cierran o se vuelven a abrir. Devuelve `null` si partiría una tabla o un bloque de código.
 */
export function replaceVisible(content: string, index: MarkdownIndex, from: number, to: number, replacement: string): MarkdownEdit | null {
  if (to <= from) return null;
  let start = index.start[from];
  let end = index.end[to - 1];
  let text = replacement;

  const holds = (span: Span) => span.from <= from && span.to >= to;
  const cell = index.blocks.find((block) => block.kind === "cell" && holds(block));
  for (const block of index.blocks) {
    if (block.kind === "cell" || block.to <= from || block.from >= to) continue;
    if (block.kind === "table" ? cell : holds(block)) continue;
    if (block.from < from || block.to > to) return null;
    start = Math.min(start, block.start);
    end = Math.max(end, block.end);
  }
  if (cell) text = text.replace(/\s*\n\s*/g, " ").replace(/\\?\|/g, "\\|");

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

  let before = content.slice(0, start);
  let after = content.slice(end);
  if (close) {
    // Una marca no puede cerrarse tras un espacio: dejaría asteriscos a la vista.
    const kept = before.trimEnd();
    before = kept + close + before.slice(kept.length);
  }
  if (reopen) {
    const kept = after.trimStart();
    after = after.slice(0, after.length - kept.length) + reopen + kept;
  }
  if (!text && after.startsWith(" ") && (!before || /\s$/.test(before))) {
    after = after.slice(1);
    end += 1;
  }
  const next = before + text + after;
  return { content: next, start, end, delta: next.length - content.length };
}
