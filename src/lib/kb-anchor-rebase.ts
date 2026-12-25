import { LOST_ANCHOR } from "./kb-markdown-index.ts";

export type Anchor = { startOffset: number | null; endOffset: number | null };

type Piece = { text: string; start: number; end: number };
const MAX_TABLE = 4_000_000;
/** Líneas iguales que se vuelven a mirar a cada lado del cambio: puede haberse borrado una idéntica. */
const MARGIN = 200;

/** Líneas con texto, sin contar las vacías. */
function linesOf(text: string): Piece[] {
  const lines: Piece[] = [];
  let start = 0;
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    if (line) lines.push({ text: line, start, end: start + line.length });
    start += raw.length + 1;
  }
  return lines;
}

/** Palabras y signos de una línea, sin las marcas de formato: ponerla en negrita no la cambia. */
const piecesOf = (line: string): Piece[] =>
  [...line.matchAll(/[\p{L}\p{N}]+|[^\s\p{L}\p{N}*_~`]/gu)].map((match) => ({ text: match[0], start: match.index, end: match.index + match[0].length }));

type Matcher = (i: number) => number | null;

/** Con qué pieza nueva se corresponde cada pieza vieja, solo si no cabe otra lectura del cambio. Si hay dudas, `null`. */
function certainMatches(old: Piece[], now: Piece[]): Matcher {
  let head = 0;
  while (head < old.length && head < now.length && old[head].text === now[head].text) head++;
  let tail = 0;
  while (tail < old.length - head && tail < now.length - head && old[old.length - 1 - tail].text === now[now.length - 1 - tail].text) tail++;
  if (head === old.length && head === now.length) return (i) => i;
  head = Math.max(0, head - MARGIN);
  tail = Math.max(0, tail - MARGIN);
  const n = old.length - head - tail;
  const m = now.length - head - tail;
  const outside = (i: number) => (i < head ? i : i >= head + n ? i - n + m : null);
  if ((n + 1) * (m + 1) > MAX_TABLE) return outside;

  const width = m + 1;
  const same = (i: number, j: number) => old[head + i].text === now[head + j].text;
  // Mejor coincidencia antes y después de cada cruce.
  const before = new Uint32Array((n + 1) * width);
  const after = new Uint32Array((n + 1) * width);
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++)
      before[i * width + j] = same(i - 1, j - 1) ? before[(i - 1) * width + j - 1] + 1 : Math.max(before[(i - 1) * width + j], before[i * width + j - 1]);
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) after[i * width + j] = same(i, j) ? after[(i + 1) * width + j + 1] + 1 : Math.max(after[(i + 1) * width + j], after[i * width + j + 1]);
  const total = after[0];
  return (at) => {
    const i = at - head;
    if (i < 0 || i >= n) return outside(at);
    let match: number | null = null;
    for (let j = 0; j <= m; j++) {
      if (before[i * width + j] + after[(i + 1) * width + j] === total) return null;
      if (j === m || !same(i, j) || before[i * width + j] + 1 + after[(i + 1) * width + j + 1] !== total) continue;
      if (match !== null) return null;
      match = j;
    }
    return match === null ? null : head + match;
  };
}

/** Parecido entre dos líneas, de 0 a 1, contando solo palabras. */
function likeness(a: string, b: string): number {
  const words = (line: string) => line.match(/[\p{L}\p{N}]+/gu) ?? [];
  const left = words(a);
  const right = words(b);
  const count = new Map<string, number>();
  for (const word of left) count.set(word, (count.get(word) ?? 0) + 1);
  let shared = 0;
  for (const word of right) {
    const rest = count.get(word) ?? 0;
    if (rest > 0) shared++;
    count.set(word, rest - 1);
  }
  return left.length + right.length === 0 ? 0 : (2 * shared) / (left.length + right.length);
}

/** Posición en la lista del único valor más alto, o `null` si hay empate o ninguno llega a la mitad. */
function clearBest(scores: number[]): number | null {
  const top = Math.max(...scores, 0);
  return top >= 0.5 && scores.filter((score) => score === top).length === 1 ? scores.indexOf(top) : null;
}

/** Huella de una línea en 31 bits: cabe en la columna de la posición. */
function lineMark(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  return (hash >>> 0) % 0x7ffffff0;
}

/**
 * Posiciones de las sugerencias pendientes cuando alguien guarda otro texto. Cada una sigue a su línea y, si la línea
 * cambió, a su palabra. Si no está claro cuál es, se da por perdida: nunca pasa a otra igual.
 * Una perdida guarda en negativo la huella de su línea; si esa línea reaparece (deshacer), se recupera.
 */
export function rebaseAnchors<T extends Anchor & { selectedText?: string | null }>(before: string, after: string, anchors: readonly T[]): Array<T & Anchor> {
  if (before === after || anchors.length === 0) return [...anchors];
  const old = linesOf(before);
  const now = linesOf(after);
  const matchLine = certainMatches(old, now);

  /** La línea nueva que sale de editar la vieja: la más parecida entre las que la rodean, y a la inversa. */
  const editedLine = (i: number): number | null => {
    let from = i;
    while (from > 0 && matchLine(from - 1) === null) from--;
    let to = i + 1;
    while (to < old.length && matchLine(to) === null) to++;
    const start = from === 0 ? 0 : (matchLine(from - 1) ?? 0) + 1;
    const end = to === old.length ? now.length : (matchLine(to) ?? 0);
    if ((to - from) * (end - start) > 400) return null;
    const best = clearBest(now.slice(start, end).map((line) => likeness(old[i].text, line.text)));
    if (best === null) return null;
    const back = clearBest(old.slice(from, to).map((line) => likeness(line.text, now[start + best].text)));
    return back === i - from ? start + best : null;
  };

  const edited = new Map<number, { line: Piece; pieces: Piece[]; nowPieces: Piece[]; match: Matcher } | null>();
  const editOf = (i: number) => {
    const known = edited.get(i);
    if (known !== undefined) return known;
    const j = editedLine(i);
    let found = null;
    if (j !== null) {
      const pieces = piecesOf(old[i].text);
      const nowPieces = piecesOf(now[j].text);
      found = { line: now[j], pieces, nowPieces, match: certainMatches(pieces, nowPieces) };
    }
    edited.set(i, found);
    return found;
  };

  const move = (start: number, end: number): { startOffset: number; endOffset: number } | null => {
    let from: number | null = null;
    let to = 0;
    for (let i = 0; i < old.length; i++) {
      if (old[i].end <= start || old[i].start >= end) continue;
      const a = Math.max(start, old[i].start) - old[i].start;
      const b = Math.min(end, old[i].end) - old[i].start;
      const j = matchLine(i);
      if (j !== null) {
        from ??= now[j].start + a;
        to = now[j].start + b;
        continue;
      }
      const edit = editOf(i);
      if (!edit) return null;
      const { line, pieces, nowPieces, match } = edit;
      let last = -1;
      for (let k = 0; k < pieces.length; k++) {
        if (pieces[k].end <= a || pieces[k].start >= b) continue;
        const at = match(k);
        // Las palabras elegidas tienen que seguir ahí, y seguidas.
        if (at === null || (last >= 0 && at !== last + 1)) return null;
        from ??= line.start + nowPieces[at].start + Math.max(0, a - pieces[k].start);
        to = line.start + nowPieces[at].start + Math.min(b, pieces[k].end) - pieces[k].start;
        last = at;
      }
      if (last === -1) return null;
    }
    return from !== null && to > from ? { startOffset: from, endOffset: to } : null;
  };

  const restore = (mark: number, column: number, length: number) => {
    const matches = now.filter((line) => lineMark(line.text) === mark);
    if (matches.length !== 1 || column >= matches[0].text.length || old.some((line) => lineMark(line.text) === mark)) return null;
    return { startOffset: matches[0].start + column, endOffset: matches[0].start + column + Math.max(1, length) };
  };

  return anchors.map((anchor) => {
    const { startOffset: start, endOffset: end } = anchor;
    if (start === null || start === LOST_ANCHOR) return anchor;
    const length = anchor.selectedText?.trim().length ?? 1;
    if (start < 0) return { ...anchor, ...restore(-2 - start, -1 - (end ?? -1), length) };
    const moved = move(start, Math.max(end ?? 0, start + 1));
    if (moved) return { ...anchor, ...moved };
    const line = old.find((item) => item.end > start);
    if (!line || line.start > start) return { ...anchor, startOffset: LOST_ANCHOR, endOffset: LOST_ANCHOR };
    return { ...anchor, startOffset: -2 - lineMark(line.text), endOffset: -1 - (start - line.start) };
  });
}
