import { compactText } from "./kb-markdown-index.ts";

/** Une las frases del guion con lo que hay en pantalla, para marcar la que suena y saber qué frase se ha tocado. */
export type KbSpan = { from: number; to: number } | null;

/** Sitio de cada frase en las letras de la pantalla (sin espacios). Van en orden: lo que no se lee, como el código, se salta. */
export function alignLines(chars: string, sources: readonly (string | null)[]): KbSpan[] {
  let at = 0;
  return sources.map((source) => {
    const needle = source ? compactText(source) : "";
    const from = needle ? chars.indexOf(needle, at) : -1;
    if (from === -1) return null;
    at = from + needle.length;
    return { from, to: at };
  });
}

/** La frase que contiene esa letra o, si cae entre dos, la siguiente; -1 si no hay más. */
export const spanAt = (spans: readonly KbSpan[], letter: number) => spans.findIndex((span) => span !== null && span.to > letter);

type Piece = { node: Text; from: number };
export type KbScreenText = { chars: string; pieces: Piece[] };

export function readScreen(root: HTMLElement): KbScreenText {
  const pieces: Piece[] = [];
  const chars: string[] = [];
  let length = 0;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    const text = compactText(node.data);
    if (!text) continue;
    pieces.push({ node, from: length });
    chars.push(text);
    length += text.length;
  }
  return { chars: chars.join(""), pieces };
}

/** El sitio en pantalla de una letra: su nodo y la posición, contando ya los espacios. */
function pointOf({ pieces }: KbScreenText, letter: number, after: boolean): { node: Text; offset: number } | null {
  let low = 0;
  let high = pieces.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (pieces[middle].from <= letter) low = middle;
    else high = middle - 1;
  }
  const piece = pieces[low];
  if (!piece) return null;
  let left = letter - piece.from;
  for (let i = 0; i < piece.node.data.length; i++) {
    if (/\s/.test(piece.node.data[i])) continue;
    if (left-- === 0) return { node: piece.node, offset: after ? i + 1 : i };
  }
  return null;
}

export function rangeOf(screen: KbScreenText, from: number, to: number): Range | null {
  const start = pointOf(screen, from, false);
  const end = to > from ? pointOf(screen, to - 1, true) : null;
  if (!start || !end) return null;
  const range = document.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  return range;
}

/** Letras que hay antes de un punto de la pantalla, o `null` si queda fuera del texto. */
export function letterAt(root: HTMLElement, node: Node, offset: number): number | null {
  if (!root.contains(node)) return null;
  const range = document.createRange();
  range.selectNodeContents(root);
  range.setEnd(node, offset);
  return compactText(range.toString()).length;
}

/** Una palabra del guion: su frase y las letras, sin espacios, entre las que está. */
export type KbWordSpot = { line: number; from: number; to: number };

/** La palabra de un texto que toca esa posición o, si no hay, la anterior. */
export function wordIn(text: string, offset: number): { from: number; to: number } {
  const words = [...text.matchAll(/[\p{L}\p{N}]+/gu)].map((match) => ({ from: match.index, to: match.index + match[0].length }));
  const word = words.find(({ to }) => to >= offset);
  return word && word.from <= offset ? word : (words.findLast(({ to }) => to <= offset) ?? word ?? { from: 0, to: 0 });
}

/** La palabra tocada dentro de una frase en pantalla. */
export function wordAt(root: HTMLElement, node: Node, offset: number): { from: number; to: number } | null {
  if (!(node instanceof Text)) return null;
  const word = wordIn(node.data, offset);
  const from = letterAt(root, node, word.from);
  return from === null ? null : { from, to: from + compactText(node.data.slice(word.from, word.to)).length };
}

/** El sitio de una palabra del guion en otro texto en pantalla, como la hoja donde se escribe. */
export function wordRange(root: HTMLElement, sources: readonly (string | null)[], { line, from, to }: KbWordSpot): Range | null {
  const screen = readScreen(root);
  const spans = alignLines(screen.chars, sources);
  const span = spans[line];
  if (span) return rangeOf(screen, Math.min(span.from + from, span.to - 1), Math.min(span.from + Math.max(to, from + 1), span.to));
  // Una figura no tiene letras: el cursor queda al final de lo que hay justo antes o, si no hay nada, al principio de lo siguiente.
  const before = spans.slice(0, line).findLast((item) => item !== null);
  const near = before ?? spans.slice(line + 1).find((item) => item !== null);
  const range = near ? rangeOf(screen, near.from, near.to) : null;
  range?.collapse(!before);
  return range;
}

/** Lo que se busca en pantalla de cada frase. El nombre del documento va fuera del texto, y la descripción de una figura no se ve. */
export const screenSources = (lines: readonly { kind: string; source: string }[]) => lines.map(({ kind, source }) => (kind === "title" || kind === "figure" ? null : source));

/** Letras de `source` que hay antes de una letra de `text`: en una fila, `text` lleva además comas entre celdas. */
export function sourceLetter(text: string, source: string, letter: number): number {
  const shown = compactText(text);
  const own = compactText(source);
  let at = 0;
  for (let i = 0; i < letter && i < shown.length; i++) if (shown[i] === own[at]) at++;
  return at;
}

/** En la dirección de la página van solo números: el texto del documento no sale de él. */
export const formatWordSpot = ({ line, from, to }: KbWordSpot) => `${line}-${from}-${to}`;
export function parseWordSpot(value: string | null): KbWordSpot | null {
  const found = /^(\d{1,7})-(\d{1,7})-(\d{1,7})$/.exec(value ?? "");
  return found ? { line: Number(found[1]), from: Number(found[2]), to: Number(found[3]) } : null;
}
