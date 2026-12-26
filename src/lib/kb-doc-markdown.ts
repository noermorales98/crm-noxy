import { Fragment, type Mark, type Node as PMNode } from "prosemirror-model";
import type { AlignType, BlockContent, Link, List, ListItem, PhrasingContent, RootContent, Table } from "mdast";
import { gfmToMarkdown } from "mdast-util-gfm";
import { defaultHandlers, toMarkdown, type Options } from "mdast-util-to-markdown";
import { readKbCallout } from "./kb-callout.ts";
import { kbSchema } from "./kb-doc-schema.ts";
import { parseKbMarkdown } from "./kb-pdf-markdown.ts";
import { readKbVisual } from "./kb-visual.ts";

/**
 * Markdown ⇄ documento del editor, sin pérdidas: cada bloque recuerda su texto original y solo se vuelve a escribir el que
 * se toca. Un bloque que el editor no sabe representar entero viaja como `raw_block`.
 */
type Original = { raw: string; gapAfter: string };
export type KbSource = { text: string; head: string; blocks: Original[]; nodes: PMNode[] };

const { nodes: N, marks: M } = kbSchema;
/** La lectura no pinta las líneas de ocho guiones o más; por eso tampoco convierten en título la línea de encima. */
const LONG_DASHES = /^[ \t]*-{8,}[ \t]*$/;

// ─── Leer ─────────────────────────────────────────────────────────────────────

/** El bloque tiene algo que el editor no representa: se conserva entero. */
class Unsupported extends Error {}

function inline(children: readonly PhrasingContent[], source: string, marks: readonly Mark[] = []): PMNode[] {
  return children.flatMap((node): PMNode[] => {
    switch (node.type) {
      case "text": {
        const value = node.value.replace(/[ \t]*\r?\n[ \t]*/g, " ");
        return value ? [kbSchema.text(value, marks)] : [];
      }
      case "strong":
        return inline(node.children, source, M.strong.create().addToSet(marks));
      case "emphasis":
        return inline(node.children, source, M.em.create().addToSet(marks));
      case "delete":
        return inline(node.children, source, M.strike.create().addToSet(marks));
      case "link":
        return inline(node.children, source, M.link.create({ href: node.url, title: node.title ?? null }).addToSet(marks));
      case "inlineCode": {
        const icon = /^icon:([A-Za-z0-9]+)$/.exec(node.value)?.[1];
        if (icon) return [N.icon.create({ name: icon }, null, marks)];
        return node.value ? [kbSchema.text(node.value, M.code.create().addToSet(marks))] : [];
      }
      case "image":
        return [N.image.create({ src: node.url, alt: node.alt ?? "", title: node.title ?? null }, null, marks)];
      case "break":
        return [N.hard_break.create(null, null, marks)];
      case "html":
      case "footnoteReference":
        return [N.raw_inline.create({ source: slice(node, source) }, null, marks)];
      default:
        throw new Unsupported(node.type);
    }
  });
}

const slice = (node: { position?: { start: { offset?: number }; end: { offset?: number } } }, source: string) =>
  source.slice(node.position?.start.offset ?? 0, node.position?.end.offset ?? 0);

function listItem(item: ListItem, source: string): PMNode {
  const children = item.children.map((child) => block(child, source));
  // «- - dentro»: un punto sin texto propio. La hoja le da su línea vacía para poder escribir en ella.
  if (children[0]?.type !== N.paragraph) children.unshift(N.paragraph.create());
  return N.list_item.createChecked({ checked: item.checked ?? null, spread: item.spread ?? false }, children);
}

function table(node: Table, source: string): PMNode {
  const width = node.children[0]?.children.length ?? 0;
  const rows = node.children.map((row, r) => {
    if (row.children.length > width) throw new Unsupported("fila más larga que la cabecera");
    const type = r === 0 ? N.table_header : N.table_cell;
    const filled = Array.from({ length: width }, (_, c) => type.createChecked({ align: node.align?.[c] ?? null }, inline(row.children[c]?.children ?? [], source)));
    return N.table_row.createChecked(null, filled);
  });
  return N.table.createChecked(null, rows);
}

function block(node: RootContent, source: string): PMNode {
  switch (node.type) {
    case "paragraph":
      return N.paragraph.createChecked(null, inline(node.children, source));
    case "heading": {
      const lastLine = slice(node, source).split(/\r?\n/).at(-1) ?? "";
      if (LONG_DASHES.test(lastLine)) return N.paragraph.createChecked(null, inline(node.children, source));
      return N.heading.createChecked({ level: node.depth }, inline(node.children, source));
    }
    case "blockquote": {
      const callout = readKbCallout(node, source);
      if (callout) return N.callout.createChecked({ kind: callout.kind }, callout.children.length ? callout.children.map((child) => block(child, source)) : [N.paragraph.create()]);
      return N.blockquote.createChecked(null, node.children.length ? node.children.map((child) => block(child, source)) : [N.paragraph.create()]);
    }
    case "list": {
      const items = node.children.map((item) => listItem(item, source));
      const spread = node.spread ?? false;
      return node.ordered ? N.ordered_list.createChecked({ start: node.start ?? 1, spread }, items) : N.bullet_list.createChecked({ spread }, items);
    }
    case "code":
      if (!node.meta && readKbVisual(node.lang, node.value)) return N.visual.create({ lang: node.lang, source: node.value.replace(/\r\n?/g, "\n") });
      return N.code_block.createChecked({ lang: node.lang ?? null, meta: node.meta ?? null }, node.value ? kbSchema.text(node.value.replace(/\r\n?/g, "\n")) : null);
    case "thematicBreak":
      return N.horizontal_rule.create();
    case "table":
      return table(node, source);
    default:
      throw new Unsupported(node.type);
  }
}

/** Lo que entiende el editor de un bloque suelto, o `null` si no lo representa entero. */
function understood(node: RootContent, source: string): PMNode | null {
  let read: PMNode;
  try {
    read = block(node, source);
  } catch {
    return null;
  }
  // La guarda: si al escribirlo y volverlo a leer no sale lo mismo, se conserva como está.
  if (isBlank(read)) return read;
  const again = blocksOf(writeKbBlock(read), false);
  return again.length === 1 && again[0].node.eq(read) ? read : null;
}

function blocksOf(text: string, guarded: boolean): { node: PMNode; from: number; to: number }[] {
  return parseKbMarkdown(text).children.map((child) => {
    const start = child.position?.start.offset ?? 0;
    const lineStart = text.lastIndexOf("\n", start - 1) + 1;
    // La sangría es del bloque: sin ella, una lista anidada cambiaría de nivel.
    const from = text.slice(lineStart, start).trim() === "" ? lineStart : start;
    const to = child.position?.end.offset ?? text.length;
    let node: PMNode | null = null;
    if (guarded) node = understood(child, text);
    else {
      try {
        node = block(child, text);
      } catch {
        // Se conserva tal cual.
      }
    }
    return { node: node ?? N.raw_block.create({ source: text.slice(from, to) }), from, to };
  });
}

export function readKbDoc(text: string): { doc: PMNode; source: KbSource } {
  // El analizador no cuenta la marca de orden de bytes: se aparta para que las posiciones cuadren.
  const bom = text.startsWith("\uFEFF") ? "\uFEFF" : "";
  const body = text.slice(bom.length);
  const found = blocksOf(body, true);
  const blocks = found.map(({ from, to }, i) => ({ raw: body.slice(from, to), gapAfter: body.slice(to, found[i + 1]?.from ?? body.length) }));
  const nodes = found.map(({ node }) => node);
  return {
    doc: N.doc.create(null, nodes.length ? nodes : [N.paragraph.create()]),
    source: { text, head: bom + body.slice(0, found[0]?.from ?? body.length), blocks, nodes },
  };
}

// ─── Escribir ─────────────────────────────────────────────────────────────────

const MARK_TYPE = { strong: "strong", em: "emphasis", strike: "delete" } as const;

type Leaf = { node: PMNode; marks: readonly Mark[] };

function phrasing(leaves: readonly Leaf[]): PhrasingContent[] {
  const out: PhrasingContent[] = [];
  const push = (node: PhrasingContent) => {
    const last = out.at(-1);
    if (node.type === "text" && last?.type === "text") last.value += node.value;
    // Dos códigos pegados se leerían como uno: los separa un espacio.
    else if (node.type === "inlineCode" && last?.type === "inlineCode") out.push({ type: "text", value: " " }, node);
    else if (node.type !== "text" || node.value) out.push(node);
  };
  for (let i = 0; i < leaves.length; ) {
    const { node, marks } = leaves[i];
    const outer = marks.filter((mark) => mark.type !== M.code);
    if (outer.length > 0) {
      // Por fuera, la marca que llega más lejos.
      const reach = (mark: Mark) => {
        let end = i;
        while (end < leaves.length && mark.isInSet(leaves[end].marks)) end++;
        return end;
      };
      const mark = outer.reduce((best, next) => (reach(next) > reach(best) ? next : best));
      const end = reach(mark);
      const children = phrasing(leaves.slice(i, end).map((leaf) => ({ node: leaf.node, marks: mark.removeFromSet(leaf.marks) })));
      i = end;
      if (mark.type === M.link) {
        push({ type: "link", url: mark.attrs.href, title: mark.attrs.title, children: children as Link["children"] });
        continue;
      }
      // `** hola **` no es negrita en Markdown: los espacios de los bordes salen fuera.
      const first = children[0];
      const before = first?.type === "text" ? (/^\s+/.exec(first.value)?.[0] ?? "") : "";
      if (first?.type === "text") first.value = first.value.slice(before.length);
      const last = children.at(-1);
      const after = last?.type === "text" ? (/\s+$/.exec(last.value)?.[0] ?? "") : "";
      if (last?.type === "text") last.value = last.value.slice(0, last.value.length - after.length);
      const kept = children.filter((child) => child.type !== "text" || child.value);
      if (before) push({ type: "text", value: before });
      if (kept.length) push({ type: MARK_TYPE[mark.type.name as keyof typeof MARK_TYPE], children: kept } as PhrasingContent);
      if (after) push({ type: "text", value: after });
      continue;
    }
    i++;
    if (node.isText) push(marks.length ? { type: "inlineCode", value: node.text! } : { type: "text", value: node.text!.replace(/\s*\n\s*/g, " ") });
    else if (node.type === N.icon) push({ type: "inlineCode", value: `icon:${node.attrs.name}` });
    else if (node.type === N.image) push({ type: "image", url: node.attrs.src, alt: node.attrs.alt, title: node.attrs.title });
    else if (node.type === N.hard_break) push({ type: "break" });
    else if (node.type === N.raw_inline) push({ type: "html", value: node.attrs.source });
  }
  return out;
}

function inlineOf(parent: PMNode): PhrasingContent[] {
  const leaves: Leaf[] = [];
  parent.forEach((node) => leaves.push({ node, marks: node.marks }));
  // Un salto al principio o al final no existe en Markdown.
  while (leaves[0]?.node.type === N.hard_break) leaves.shift();
  while (leaves.at(-1)?.node.type === N.hard_break) leaves.pop();
  const out = phrasing(leaves);
  out.forEach((node, i) => {
    if (node.type !== "text") return;
    if (i === 0 || out[i - 1].type === "break") node.value = node.value.replace(/^\s+/, "");
    if (i === out.length - 1 || out[i + 1].type === "break") node.value = node.value.replace(/\s+$/, "");
  });
  return out.filter((node) => node.type !== "text" || node.value);
}

/** Sin nada que guardar: un párrafo vacío, o una lista o cita con solo párrafos vacíos. Un recuadro se ve aunque esté vacío. */
function isBlank(node: PMNode): boolean {
  if (node.isTextblock) return node.type !== N.code_block && inlineOf(node).length === 0;
  if (node.isLeaf || node.type === N.table || node.type === N.callout) return false;
  return node.children.every(isBlank);
}

function toMdast(node: PMNode): BlockContent {
  const inside = () => node.children.filter((child) => !isBlank(child)).map(toMdast);
  switch (node.type) {
    case N.heading:
      return { type: "heading", depth: node.attrs.level, children: inlineOf(node) };
    case N.blockquote:
      return { type: "blockquote", children: inside() };
    case N.callout: {
      // La marca va tal cual, en su propio renglón y pegada al primer párrafo.
      const [first, ...rest] = inside();
      const mark = (after: string): PhrasingContent => ({ type: "html", value: `[!${node.attrs.kind}]${after}` });
      if (first?.type === "paragraph") return { type: "blockquote", children: [{ type: "paragraph", children: [mark("\n"), ...first.children] }, ...rest] };
      return { type: "blockquote", children: [{ type: "paragraph", children: [mark("")] }, ...(first ? [first] : []), ...rest] };
    }
    case N.visual:
      return { type: "code", lang: node.attrs.lang, value: node.attrs.source };
    case N.bullet_list:
    case N.ordered_list:
      return {
        type: "list",
        ordered: node.type === N.ordered_list,
        start: node.type === N.ordered_list ? node.attrs.start : null,
        spread: node.attrs.spread,
        children: node.children.map((item): ListItem => {
          const children = item.children.filter((child) => !isBlank(child)).map(toMdast);
          // Markdown solo admite la casilla delante de un texto: sin él quedaría un «[ ]» escrito.
          const checked = children[0]?.type === "paragraph" ? item.attrs.checked : null;
          return { type: "listItem", spread: item.attrs.spread, checked, children };
        }),
      } satisfies List;
    case N.code_block:
      return { type: "code", lang: node.attrs.lang, meta: node.attrs.meta, value: node.textContent };
    case N.horizontal_rule:
      return { type: "thematicBreak" };
    case N.table: {
      const head = node.firstChild;
      const align = head ? head.children.map((cell): AlignType => cell.attrs.align) : [];
      return { type: "table", align, children: node.children.map((row) => ({ type: "tableRow", children: row.children.map((cell) => ({ type: "tableCell", children: inlineOf(cell) })) })) };
    }
    case N.raw_block:
      return { type: "html", value: node.attrs.source };
    default:
      return { type: "paragraph", children: inlineOf(node) };
  }
}

const encode = (char: string) => `&#x${char.codePointAt(0)!.toString(16).toUpperCase()};`;
/** Si ese tachado empieza (o acaba) por algo que no es una letra. */
const strikeEdge = (node: PhrasingContent | undefined, side: "start" | "end") => {
  if (node?.type !== "delete") return false;
  const edge = side === "start" ? node.children[0] : node.children.at(-1);
  return edge?.type !== "text" || !(side === "start" ? /^[\p{L}\p{N}]/u : /[\p{L}\p{N}]$/u).test(edge.value);
};

const OPTIONS: Options = {
  bullet: "-",
  bulletOther: "*",
  bulletOrdered: ".",
  emphasis: "*",
  strong: "*",
  rule: "-",
  fences: true,
  listItemIndent: "one",
  extensions: [
    // Sin la parte de enlaces sueltos: escaparía `https://` y `@` en el texto normal.
    { extensions: gfmToMarkdown({ tablePipeAlign: false }).extensions!.filter((ext) => !ext.unsafe?.some((rule) => rule.character === "@")) },
  ],
  handlers: {
    // Dos espacios se leen bien en todas partes; la barra solo hace falta con dos saltos seguidos.
    break: (node, parent) => {
      const siblings = (parent?.children ?? []) as PhrasingContent[];
      const i = siblings.indexOf(node);
      return siblings[i - 1]?.type === "break" || siblings[i + 1]?.type === "break" ? "\\\n" : "  \n";
    },
    // Un guion bajo entre letras nunca es cursiva: `mi_archivo` se queda como se escribió.
    text: (node, parent, state, info) => {
      const text = defaultHandlers.text(node, parent, state, info).replace(/(?<=[\p{L}\p{N}])\\_(?=[\p{L}\p{N}])/gu, "_");
      const siblings = (parent?.children ?? []) as PhrasingContent[];
      const i = siblings.indexOf(node);
      // `a~~(b)~~c` no se lee como tachado: la letra pegada se escribe con su código.
      const head = strikeEdge(siblings[i - 1], "end") ? text.replace(/^[\p{L}\p{N}]/u, encode) : text;
      return strikeEdge(siblings[i + 1], "start") ? head.replace(/[\p{L}\p{N}]$/u, encode) : head;
    },
  },
};

function writeKbBlock(node: PMNode, other = false): string {
  if (node.type === N.raw_block) return node.attrs.source as string;
  const options: Options = other ? { ...OPTIONS, bullet: "*", bulletOther: "-", bulletOrdered: ")" } : OPTIONS;
  return toMarkdown({ type: "root", children: [toMdast(node)] }, options).replace(/\n$/, "");
}

const keys = new WeakMap<PMNode, string>();
const keyOf = (node: PMNode) => {
  const known = keys.get(node) ?? JSON.stringify(node.toJSON());
  keys.set(node, known);
  return known;
};
const written = new WeakMap<PMNode, string>();

const isList = (node: PMNode | undefined) => node?.type === N.bullet_list || node?.type === N.ordered_list;
const markerOf = (text: string) => /^[ \t]*(?:([-*+])|\d+([.)]))/.exec(text)?.slice(1).find(Boolean) ?? "";

/** Un bloque sin cerrar (tres comillas sin su pareja) se tragaría lo que se escriba debajo. */
const endsOpen = (raw: string) => {
  const last = parseKbMarkdown(`${raw}\n\nx`).children.at(-1);
  return !(last?.type === "paragraph" && last.children.length === 1 && last.children[0].type === "text" && last.children[0].value === "x");
};

const alone = new WeakMap<Original, boolean>();
/** Si ese texto se lee igual fuera de su sitio: una lista que empieza en 3 depende de lo que tenga encima. */
const readsAlone = (original: Original, node: PMNode) => {
  const known = alone.get(original) ?? (node.type === N.raw_block || (([only, more]) => !more && only?.node.eq(node))(blocksOf(original.raw, false)));
  alone.set(original, known);
  return known;
};

/** A qué bloque original corresponde cada nodo: primero el mismo objeto y, si no, uno idéntico que quede libre. */
function matchOriginals(nodes: readonly PMNode[], source: KbSource): (number | null)[] {
  const byNode = new Map(source.nodes.map((node, i) => [node, i]));
  const used = new Set<number>();
  const found = nodes.map((node) => {
    const i = byNode.get(node);
    if (i === undefined || used.has(i)) return null;
    used.add(i);
    return i;
  });
  if (!found.includes(null)) return found;
  const free = new Map<string, number[]>();
  source.nodes.forEach((node, i) => {
    if (used.has(i)) return;
    const key = keyOf(node);
    free.set(key, [...(free.get(key) ?? []), i]);
  });
  return found.map((i, at) => i ?? free.get(keyOf(nodes[at]))?.shift() ?? null);
}

export function writeKbDoc(doc: PMNode, source: KbSource): string {
  const all = doc.children;
  const matches = matchOriginals(all, source);
  const items = all.map((node, i) => ({ node, original: matches[i] })).filter(({ node, original }) => original !== null || !isBlank(node));
  if (items.length === source.blocks.length && items.every(({ original }, i) => original === i)) return source.text;
  if (items.length === 0) return "";

  const lastOriginal = source.blocks.length - 1;
  /** El hueco que ya había junto a un bloque original, si separa de verdad. */
  const gapBetween = (before: number | null, after: number | null) => {
    const at = before ?? (after === null ? null : after - 1);
    const gap = at === null || at < 0 || at === lastOriginal ? "" : source.blocks[at].gapAfter;
    return /\n[ \t]*\r?\n/.test(gap) ? gap : "\n\n";
  };
  let out = items[0].original === 0 ? source.head : "";
  let marker = "";
  items.forEach(({ node, original }, i) => {
    const previous = items[i - 1];
    const inPlace = previous !== undefined && previous.original !== null && original === previous.original + 1;
    let text: string;
    if (original !== null && (inPlace || (!previous && original === 0) || readsAlone(source.blocks[original], node))) text = source.blocks[original].raw;
    else {
      text = written.get(node) ?? writeKbBlock(node);
      written.set(node, text);
    }
    if (previous && !inPlace && isList(previous.node)) {
      // Dos listas seguidas con el mismo signo serían una sola, y lo que empieza con sangría sería de la lista.
      if (isList(node) && markerOf(text) === marker) text = writeKbBlock(node, marker === "-" || marker === ".");
      else if (/^[ \t]/.test(text)) text = node.type === N.raw_block ? text.trimStart() : writeKbBlock(node);
    }
    if ((node.type === N.code_block || node.type === N.visual) && original !== null && i < items.length - 1 && items[i + 1].original !== original + 1) {
      // Con otro vecino debajo, el código se cierra si se lo tragaría. Con sangría, tampoco separa de otro código ni de una lista.
      const next = items[i + 1].node;
      if (((isList(next) || next.type === N.code_block) && /^[ \t]/.test(text)) || endsOpen(text)) text = writeKbBlock(node);
    }
    marker = markerOf(text);
    out += (previous === undefined ? "" : inPlace ? source.blocks[previous.original!].gapAfter : gapBetween(previous.original, original)) + text;
  });
  const last = items.at(-1)!;
  return out + (last.original === lastOriginal && lastOriginal >= 0 ? source.blocks[lastOriginal].gapAfter : source.text.endsWith("\n") ? "\n" : "");
}

/** El texto de unos bloques, con sus posiciones: para trabajar solo sobre lo elegido. */
export function kbBlocksText(doc: PMNode, source: KbSource, from: number, to: number): { start: number; end: number; text: string } {
  const whole = writeKbDoc(doc, source);
  if (to <= from) return { start: whole.length, end: whole.length, text: "" };
  const children = doc.children;
  const cut = (upTo: number) => writeKbDoc(N.doc.create(null, Fragment.from(children.slice(0, upTo))), source).trimEnd().length;
  const start = from === 0 ? 0 : cut(from);
  const end = cut(to);
  const lead = /^\s*/.exec(whole.slice(start, end))![0].length;
  return { start: start + lead, end, text: whole.slice(start + lead, end) };
}
