import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import { unified } from "unified";
import type { Blockquote } from "mdast";
import { readKbCallout } from "./kb-callout.ts";
import { readKbVisual } from "./kb-visual.ts";

/**
 * Une lo que se ve de una página con su texto Markdown. Los espacios no cuentan: la pantalla y el Markdown los
 * escriben distinto. Así una selección se encuentra aunque cruce negritas, enlaces, puntos de una lista o párrafos.
 */
type Span = { start: number; end: number; from: number; to: number };
type InlineSpan = Span & { open: string; close: string; code: boolean };
type BlockSpan = Span & { kind: "table" | "cell" | "code" | "heading" | "item" | "paragraph" };

export type MarkdownIndex = {
  /** Letras visibles, en orden y sin espacios. */
  chars: string;
  /** Dónde empieza y acaba en el Markdown cada letra de `chars`. */
  start: number[];
  end: number[];
  inline: InlineSpan[];
  blocks: BlockSpan[];
  /** Lo que está en el Markdown y no se lee en la pantalla: dibujos y marcas de recuadro. Ningún cambio puede llevárselo. */
  hidden: { start: number; end: number }[];
};

type MdNode = {
  type: string;
  value?: string;
  lang?: string | null;
  children?: MdNode[];
  position?: { start: { offset?: number }; end: { offset?: number } };
};

const INLINE = new Set(["strong", "emphasis", "delete", "link", "linkReference"]);
const BLOCK: Record<string, BlockSpan["kind"]> = { table: "table", tableCell: "cell", code: "code", heading: "heading", listItem: "item", paragraph: "paragraph" };
const ENTITY = /^&(?:#\d{1,7}|#[xX][\da-fA-F]{1,6}|[A-Za-z][A-Za-z\d]{1,31});/;

export const compactText = (text: string) => text.replace(/\s+/g, "");

const parser = unified().use(remarkParse).use(remarkGfm);

/** Leer Markdown con miles de marcas seguidas tarda segundos, y a esto se llega desde un enlace público. */
const MAX_LENGTH = 400_000;
const MAX_MARKS = 40_000;
const MAX_LIST_ITEMS = 6_000;
/** Lo que tarda un bloque crece con el cuadrado de sus marcas; repartidas en muchos párrafos no molestan. */
const MAX_BLOCK_WORK = 30_000_000;

function isTooHeavy(content: string): boolean {
  if (content.length > MAX_LENGTH || (content.match(/^[ \t>]*(?:[-*+]|\d+[.)])[ \t]/gm)?.length ?? 0) > MAX_LIST_ITEMS) return true;
  let marks = 0;
  let work = 0;
  for (const block of content.split(/\n[ \t]*\r?\n/)) {
    const count = block.match(/[*_~`[\]<>&|@]|\S\.(?=\S)/g)?.length ?? 0;
    marks += count;
    work += count * count;
  }
  return marks > MAX_MARKS || work > MAX_BLOCK_WORK;
}

/** `null` si la página es demasiado larga o enrevesada para situar una selección. */
export function buildMarkdownIndex(content: string): MarkdownIndex | null {
  if (isTooHeavy(content)) return null;
  try {
    return readMarkdown(content);
  } catch {
    // Miles de citas o listas anidadas agotan la pila del lector.
    return null;
  }
}

function readMarkdown(content: string): MarkdownIndex {
  const index: MarkdownIndex = { chars: "", start: [], end: [], inline: [], blocks: [], hidden: [] };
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
      if (chars.length > from) index.inline.push({ start, end, from, to: chars.length, open: content.slice(start, start + ticks), close: content.slice(end - ticks, end), code: true });
      return;
    }
    if (node.type === "code") {
      if (readKbVisual(node.lang, node.value ?? "")) {
        index.hidden.push({ start, end });
        return;
      }
      const fenced = /^[`~]/.test(content.slice(start, end));
      const firstLine = content.indexOf("\n", start);
      pushValue(node.value ?? "", fenced && firstLine !== -1 && firstLine < end ? firstLine + 1 : start, end, true);
    }
    // La marca `[!NOTE]` de un recuadro tampoco se ve.
    const callout = node.type === "blockquote" ? readKbCallout(node as Blockquote, content) : null;
    const children = (callout?.children as MdNode[] | undefined) ?? node.children ?? [];
    if (callout) {
      const mark = node.children![0].children![0].position?.start.offset ?? start;
      index.hidden.push({ start: mark, end: mark + callout.kind.length + 3 });
      // Su primer párrafo empieza después de la marca: quitarlo no quita el recuadro.
      const inside = children[0]?.children?.[0]?.position?.start;
      if (inside && children[0].position && inside.offset! > mark && children[0].position.start.offset === mark) children[0] = { ...children[0], position: { ...children[0].position, start: inside } };
    }
    for (const child of children) visit(child, start, end);
    if (chars.length === from) return;

    if (INLINE.has(node.type) && node.children?.length) {
      const inside = node.children[0].position?.start.offset ?? start;
      const after = node.children[node.children.length - 1].position?.end.offset ?? end;
      index.inline.push({ start, end, from, to: chars.length, open: content.slice(start, inside), close: content.slice(after, end), code: false });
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

/** `startOffset` de una sugerencia cuyo texto cambió después: no se vuelve a buscar, caería en otra frase igual. */
export const LOST_ANCHOR = -1;
/** Cualquier posición negativa está perdida; las menores de -1 llevan la huella de su línea (`kb-anchor-rebase.ts`). */
export const isLostAnchor = (startOffset: number | null | undefined) => typeof startOffset === "number" && startOffset < 0;

/**
 * Encuentra el texto elegido. Si sigue donde estaba, es ese. Si se movió, solo vale cuando es el único igual:
 * con varios no se adivina, porque el cambio caería en otra frase.
 */
export function locateText(index: MarkdownIndex, text: string, startOffset?: number | null): Located {
  const needle = compactText(text);
  const all = findAll(index.chars, needle);
  const inHidden = startOffset != null && index.hidden.some(({ start, end }) => startOffset >= start && startOffset < end);
  if (all.length === 0 || inHidden || isLostAnchor(startOffset)) return { ok: false, reason: "missing" };
  if (startOffset != null) {
    const exact = indexAtOffset(index, startOffset);
    if (all.includes(exact)) return { ok: true, from: exact, to: exact + needle.length };
  }
  const whole = all.filter((at) => wordEdge(index, at) && wordEdge(index, at + needle.length));
  if (whole.length === 0) return { ok: false, reason: "missing" };
  if (whole.length > 1) return { ok: false, reason: "ambiguous" };
  return { ok: true, from: whole[0], to: whole[0] + needle.length };
}

