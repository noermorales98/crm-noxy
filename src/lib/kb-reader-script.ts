import type { Blockquote, Heading, RootContent, Table } from "mdast";
import { readKbCallout } from "./kb-callout.ts";
import { buildMarkdownIndex, compactText, findAll, indexAtOffset, nearest } from "./kb-markdown-index.ts";
import { parseKbMarkdown } from "./kb-pdf-markdown.ts";
import { applySuggestionToContent } from "./kb-suggestions.ts";
import { readKbVisual } from "./kb-visual.ts";

/** El guion de una lectura en voz alta: qué frases tiene un documento de Docs, en qué orden y en qué parte. Sin pantalla ni voz. */
export type KbReaderLine = {
  /** Lo que se ve en grande. */
  text: string;
  /** Lo que dice la voz: sin símbolos ni direcciones, y con la misma longitud que `text` para marcar la palabra que suena. */
  say: string;
  /** El mismo texto como está escrito en el documento, para buscarlo o ligarle una nota. */
  source: string;
  kind: "title" | "heading" | "text" | "row" | "figure";
  /** La frase se puede cambiar desde el lector. */
  editable: boolean;
  /** Bloque del Markdown donde está. `null` en el nombre del documento, que no forma parte del texto. */
  block: { start: number; end: number } | null;
  /** Letras del bloque, sin espacios, que van antes de la frase. */
  before: number;
  /** Punto o número de su lista. */
  marker?: string;
  /** Lo que se enseña tal cual: una imagen, un gráfico, código o la tabla hasta esta fila. */
  markdown?: string;
};
export type KbReaderPart = { title: string; level: number; line: number };
export type KbReaderScript = { lines: KbReaderLine[]; parts: KbReaderPart[] };

/** Más allá, una frase no cabe en grande y algunas voces se cortan. */
const MAX_LINE = 240;
const LONG_DASHES = /^[ \t]*-{8,}[ \t]*$/;
const ABBREVIATION = /(?:^|[\s(¿¡«"])(?:Sra?|Srta|Dra?|Lic|Ing|Arq|Prof|Mtr[oa]|Ud|Uds|Av|Col|No|Núm|Pág|págs?|aprox|p|ej|vs|S|A|C|V)\.$/;

type MdNode = { type: string; value?: string; alt?: string | null; children?: MdNode[]; position?: { start: { offset?: number }; end: { offset?: number } } };
const startOf = (node: MdNode) => node.position?.start.offset ?? 0;
const endOf = (node: MdNode) => node.position?.end.offset ?? 0;

const blank = (match: string) => " ".repeat(match.length);

/** Cambia cada cosa que no se dice por el mismo número de espacios. */
function spoken(text: string): string {
  return text
    .replace(/(?:https?:\/\/|www\.)[^\s)»"]+/gi, (url) => "enlace".padEnd(url.length).slice(0, url.length))
    .replace(/[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\uFE0F\u200D]/gu, blank)
    .replace(/[*_~`^|<>#\\[\]{}←→↑↓⇒➜•·▪►✓✔✗✘─-╿■-◿]/g, " ");
}

const segmenter = new Intl.Segmenter("es", { granularity: "sentence" });

/** Las frases de un texto; las que no caben en pantalla se parten por su puntuación. */
function sentences(text: string): string[] {
  const found: string[] = [];
  for (const { segment } of segmenter.segment(text)) {
    const last = found.at(-1);
    // Un «?» dentro de una dirección no acaba una frase: después de una frase hay un espacio.
    if (last !== undefined && (!/\s$/.test(last) || ABBREVIATION.test(last.trimEnd()))) found[found.length - 1] = last + segment;
    else found.push(segment);
  }
  return found.flatMap((sentence) => {
    const parts: string[] = [];
    let rest = sentence.trim();
    while (rest.length > MAX_LINE) {
      const head = rest.slice(0, MAX_LINE);
      const stop = Math.max(...[...head.matchAll(/[,;:)—](?=\s)/g)].map((match) => match.index + 1), 0);
      const cut = stop > MAX_LINE / 3 ? stop : head.lastIndexOf(" ") > 0 ? head.lastIndexOf(" ") : MAX_LINE;
      parts.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    return rest ? [...parts, rest] : parts;
  });
}

/** Texto visible de una línea de Markdown. Las imágenes que lleva dentro se apuntan aparte. */
function inlineText(node: MdNode, images: MdNode[]): string {
  if (node.type === "text") return node.value ?? "";
  if (node.type === "inlineCode") return /^icon:[A-Za-z0-9]+$/.test(node.value ?? "") ? "" : (node.value ?? "");
  if (node.type === "break") return " ";
  if (node.type === "image") images.push(node);
  return (node.children ?? []).map((child) => inlineText(child, images)).join("");
}
const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

export function buildKbReaderScript(title: string, content: string): KbReaderScript {
  const lines: KbReaderLine[] = [];
  const parts: KbReaderPart[] = [];

  for (const top of parseKbMarkdown(content).children) {
    const block = { start: startOf(top), end: endOf(top) };
    let before = 0;

    const push = (line: Pick<KbReaderLine, "text" | "kind"> & Partial<KbReaderLine>) => {
      const source = line.source ?? line.text;
      lines.push({ say: spoken(line.text), editable: line.kind === "text" || line.kind === "heading", block, before, ...line, source });
      if (line.kind !== "figure") before += compactText(source).length;
    };
    const figure = (node: MdNode, text: string) => push({ kind: "figure", text: oneLine(text), markdown: content.slice(startOf(node), endOf(node)) });

    const prose = (node: MdNode, kind: "text" | "heading", marker?: string) => {
      const images: MdNode[] = [];
      const text = oneLine(inlineText(node, images));
      sentences(text).forEach((sentence, i) => push({ kind, text: sentence, ...(marker && i === 0 ? { marker } : {}) }));
      for (const image of images) figure(image, image.alt ?? "");
    };

    const table = (node: Table) => {
      node.children.forEach((row, i) => {
        const cells = row.children.map((cell) => oneLine(inlineText(cell as MdNode, []))).filter(Boolean);
        if (cells.length === 0) return;
        // La línea de guiones va detrás de la cabecera: sin ella no se dibuja como tabla.
        const end = i === 0 && node.children[1] ? startOf(node.children[1]) : endOf(row);
        push({ kind: "row", text: cells.join(", "), source: cells.join(" "), ...(node === (top as unknown) ? { markdown: content.slice(block.start, end).trimEnd() } : {}) });
      });
    };

    const visit = (node: RootContent, marker?: string): void => {
      switch (node.type) {
        case "heading": {
          // La pantalla no pinta las líneas largas de guiones, y por eso tampoco hacen título del párrafo de encima.
          const lastLine = content.slice(startOf(node), endOf(node)).split(/\r?\n/).at(-1) ?? "";
          if (LONG_DASHES.test(lastLine)) return prose(node, "text", marker);
          const name = oneLine(inlineText(node as MdNode, []));
          if (name) parts.push({ title: name, level: (node as Heading).depth, line: lines.length + 1 });
          return prose(node, "heading", marker);
        }
        case "paragraph":
          return prose(node, "text", marker);
        case "blockquote":
          return (readKbCallout(node as Blockquote, content)?.children ?? node.children).forEach((child) => visit(child));
        case "list":
          return node.children.forEach((item, i) => item.children.forEach((child, c) => visit(child, c > 0 ? undefined : node.ordered ? `${(node.start ?? 1) + i}.` : "•")));
        case "table":
          return table(node);
        case "code": {
          const visual = readKbVisual(node.lang, node.value);
          return figure(node, visual?.kind === "chart" ? visual.title : "");
        }
      }
    };
    visit(top);
  }

  if (lines.length === 0) return { lines, parts: [] };
  const name = oneLine(title) || "Sin título";
  lines.unshift({ text: name, say: spoken(name), source: name, kind: "title", editable: false, block: null, before: 0 });
  // Lo que va antes del primer título es una parte con el nombre del documento.
  if (parts[0]?.line !== 1) parts.unshift({ title: name, level: 1, line: 0 });
  return { lines, parts };
}

/** Dónde está la frase dentro de su bloque, o `null` si el documento ya no la tiene ahí. */
function placeInBlock(content: string, line: KbReaderLine) {
  if (!line.block) return null;
  const text = content.slice(line.block.start, line.block.end);
  const index = buildMarkdownIndex(text);
  const found = index ? findAll(index.chars, compactText(line.source)) : [];
  if (!index || found.length === 0) return null;
  return { text, at: index.start[nearest(found, line.before)] };
}

/** Sitio de la frase en el Markdown, para ligarle una nota. */
export function lineAnchor(content: string, line: KbReaderLine): number | null {
  const place = placeInBlock(content, line);
  return place && line.block!.start + place.at;
}

/** Cambia una sola frase; vacía, la quita. Se trabaja sobre su bloque: así vale también para un libro entero. */
export function changeKbReaderLine(content: string, line: KbReaderLine, text: string): { ok: true; content: string } | { ok: false; reason: string } {
  if (!line.editable || !line.block) return { ok: false, reason: "Esto no se puede cambiar desde aquí. Déjalo como nota" };
  const place = placeInBlock(content, line);
  if (!place) return { ok: false, reason: "Esa frase ya no está igual en el documento. Déjalo como nota" };
  const wanted = text.trim();
  const done = applySuggestionToContent(place.text, { type: wanted ? "REPLACE" : "DELETE", selectedText: line.source, suggestedText: wanted || null, startOffset: place.at });
  if (!done.ok) return done;
  return { ok: true, content: content.slice(0, line.block.start) + done.content + content.slice(line.block.end) };
}

/** Frase que contiene un punto del Markdown (o la siguiente); -1 si no hay ninguna. */
export function lineAtOffset(content: string, lines: readonly KbReaderLine[], offset: number): number {
  const first = lines.findIndex((line) => line.block && line.block.end > offset);
  if (first === -1) return -1;
  const { start, end } = lines[first].block!;
  const index = offset > start ? buildMarkdownIndex(content.slice(start, end)) : null;
  return lastBefore(lines, first, index ? indexAtOffset(index, offset - start) : 0);
}

/** La última frase del bloque de `first` que empieza en esa letra o antes. */
function lastBefore(lines: readonly KbReaderLine[], first: number, letter: number): number {
  const { start } = lines[first].block!;
  let found = first;
  for (let i = first; i < lines.length && lines[i].block?.start === start && lines[i].before <= letter; i++) found = i;
  return found;
}

/** Frase del bloque que contiene `offset`, contando `letter` letras sin espacios desde el principio del bloque; -1 si no hay ninguna. */
export function lineInBlock(content: string, lines: readonly KbReaderLine[], offset: number, letter: number): number {
  const at = lineAtOffset(content, lines, offset);
  const start = at === -1 ? undefined : lines[at].block?.start;
  return at === -1 ? -1 : lastBefore(lines, lines.findIndex(({ block }) => block !== null && block.start === start), letter);
}

/** Tras cambiar el texto, la frase igual más cercana a donde se estaba; -1 si ya no está. */
export function relocateLine(lines: readonly KbReaderLine[], text: string, near: number): number {
  let found = -1;
  lines.forEach((line, i) => {
    if (line.text === text && (found === -1 || Math.abs(i - near) < Math.abs(found - near))) found = i;
  });
  return found;
}
