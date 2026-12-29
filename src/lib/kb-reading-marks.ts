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
