import { Schema, type DOMOutputSpec, type Node as PMNode, type NodeSpec } from "prosemirror-model";
import { tableNodes } from "prosemirror-tables";
import { isKbCalloutKind, kbCalloutAttrs } from "./kb-callout.ts";
import { readKbVisual } from "./kb-visual.ts";

/** Lo que el editor de Docs sabe representar. Todo lo demás viaja como `raw_block` o `raw_inline`, con su texto original. */

const SAFE_URL = /^(?:https?:|mailto:|tel:|\/(?!\/)|#)/i;
/** Dirección que se puede abrir; una con `javascript:` u otro esquema raro no lo es. */
export const isSafeKbUrl = (url: string) => SAFE_URL.test(url.trim());

/** Lo que escribe una persona en «Dirección»: `noxy.mx` pasa a ser un enlace completo. `null` si no se puede abrir. */
export function normalizeKbUrl(input: string): string | null {
  const url = input.trim();
  if (!url || /\s/.test(url)) return null;
  if (isSafeKbUrl(url)) return url;
  if (/^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/.test(url)) return `mailto:${url}`;
  if (/^[a-z][a-z0-9+.-]*:(?!\d)/i.test(url)) return null;
  return /^[\p{L}\p{N}-]+(\.[\p{L}\p{N}-]+)+([/:?#].*)?$/u.test(url) ? `https://${url}` : null;
}

const cells = tableNodes({
  tableGroup: "block",
  cellContent: "flat*",
  cellAttributes: {
    align: {
      default: null,
      getFromDOM: (dom) => (/^(left|center|right)$/.test(dom.style.textAlign) ? dom.style.textAlign : null),
      setDOMAttr: (value, attrs) => {
        if (value) attrs.style = `text-align: ${value}`;
      },
    },
  },
});

const heading = (level: number) => ({ tag: `h${level}`, attrs: { level } });
const looseItems = (dom: HTMLElement) => ({ spread: false, start: Number(dom.getAttribute("start")) || 1 });

const nodes: Record<string, NodeSpec> = {
  doc: { content: "block+" },
  paragraph: { content: "inline*", group: "block", parseDOM: [{ tag: "p" }], toDOM: () => ["p", 0] },
  heading: {
    attrs: { level: { default: 2 } },
    content: "flat*",
    group: "block",
    defining: true,
    parseDOM: [1, 2, 3, 4, 5, 6].map(heading),
    toDOM: (node) => [`h${node.attrs.level}`, node.attrs.level === 1 ? { class: "kb-h1" } : {}, 0],
  },
  blockquote: { content: "block+", group: "block", defining: true, parseDOM: [{ tag: "blockquote" }], toDOM: () => ["blockquote", 0] },
  callout: {
    attrs: { kind: { default: "NOTE" } },
    content: "block+",
    group: "block",
    defining: true,
    parseDOM: [{ tag: "aside[data-callout]", getAttrs: (dom) => (isKbCalloutKind(dom.dataset.callout ?? "") ? { kind: dom.dataset.callout } : false) }],
    toDOM: (node) => ["aside", kbCalloutAttrs(node.attrs.kind), 0],
  },
  bullet_list: {
    attrs: { spread: { default: false } },
    content: "list_item+",
    group: "block",
    parseDOM: [{ tag: "ul", getAttrs: looseItems }],
    toDOM: () => ["ul", { class: "kb-list" }, 0],
  },
  ordered_list: {
    attrs: { start: { default: 1 }, spread: { default: false } },
    content: "list_item+",
    group: "block",
    parseDOM: [{ tag: "ol", getAttrs: looseItems }],
    toDOM: (node) => ["ol", { class: "kb-list", ...(node.attrs.start === 1 ? {} : { start: node.attrs.start }) }, 0],
  },
  list_item: {
    attrs: { checked: { default: null }, spread: { default: false } },
    content: "paragraph block*",
    defining: true,
    parseDOM: [
      {
        tag: "li",
        getAttrs: (dom) => {
          const box = dom.querySelector<HTMLInputElement>(":scope > input[type=checkbox], :scope > p:first-child > input[type=checkbox]");
          const state = dom.getAttribute("data-checked") ?? dom.getAttribute("aria-checked");
          return { checked: box ? box.hasAttribute("checked") : state === null ? null : state === "true" };
        },
      },
    ],
    toDOM: (node): DOMOutputSpec =>
      node.attrs.checked === null ? ["li", 0] : ["li", { class: "task-list-item", "data-checked": String(node.attrs.checked) }, 0],
  },
  code_block: {
    attrs: { lang: { default: null }, meta: { default: null } },
    content: "text*",
    marks: "",
    group: "block",
    code: true,
    defining: true,
    parseDOM: [{ tag: "pre", preserveWhitespace: "full", getAttrs: (dom) => ({ lang: dom.getAttribute("data-lang") }) }],
    toDOM: (node) => ["pre", node.attrs.lang ? { "data-lang": node.attrs.lang } : {}, ["code", 0]],
  },
  /** Un gráfico o un diagrama que se entiende entero (`kb-visual.ts`). Se cambia en su ventana, no letra a letra. */
  visual: {
    attrs: { lang: {}, source: {} },
    group: "block",
    atom: true,
    selectable: true,
    draggable: true,
    parseDOM: [
      {
        tag: "pre[data-kb-visual]",
        priority: 60,
        getAttrs: (dom) => {
          const [lang, source] = [dom.getAttribute("data-kb-visual"), dom.textContent ?? ""];
          return readKbVisual(lang, source) ? { lang, source } : false;
        },
      },
    ],
    toDOM: (node) => ["pre", { "data-kb-visual": node.attrs.lang }, ["code", node.attrs.source]],
    leafText: (node: PMNode) => node.attrs.source as string,
  },
  horizontal_rule: { group: "block", parseDOM: [{ tag: "hr" }], toDOM: () => ["hr"] },
  raw_block: {
    attrs: { source: {} },
    group: "block",
    atom: true,
    selectable: true,
    parseDOM: [{ tag: "div[data-kb-raw]", getAttrs: (dom) => ({ source: dom.getAttribute("data-kb-raw") ?? "" }) }],
    toDOM: (node) => ["div", { "data-kb-raw": node.attrs.source }, node.attrs.source],
  },
  ...cells,
  table: { ...cells.table, toDOM: () => ["div", { class: "kb-table-wrap" }, ["table", ["tbody", 0]]] },
  text: { group: "inline flat" },
  image: {
    attrs: { src: {}, alt: { default: "" }, title: { default: null } },
    inline: true,
    group: "inline flat",
    draggable: true,
    parseDOM: [
      {
        tag: "img[src]",
        getAttrs: (dom) => {
          const own = dom.getAttribute("data-kb-src");
          const src = own ?? dom.getAttribute("src") ?? "";
          return own !== null || /^(https?:\/\/|\/(?!\/))/i.test(src) ? { src, alt: dom.getAttribute("alt") ?? "", title: dom.getAttribute("title") } : false;
        },
      },
    ],
    toDOM: (node) => ["img", { src: node.attrs.src, "data-kb-src": node.attrs.src, alt: node.attrs.alt, ...(node.attrs.title ? { title: node.attrs.title } : {}) }],
  },
  icon: {
    attrs: { name: {} },
    inline: true,
    group: "inline flat",
    parseDOM: [{ tag: "span[data-kb-icon]", getAttrs: (dom) => ({ name: dom.getAttribute("data-kb-icon") }) }],
    toDOM: (node) => ["span", { "data-kb-icon": node.attrs.name }],
  },
  raw_inline: {
    attrs: { source: {} },
    inline: true,
    group: "inline flat",
    parseDOM: [{ tag: "span[data-kb-raw]", getAttrs: (dom) => ({ source: dom.getAttribute("data-kb-raw") ?? "" }) }],
    toDOM: (node) => ["span", { "data-kb-raw": node.attrs.source }, node.attrs.source],
    leafText: (node: PMNode) => node.attrs.source as string,
  },
  hard_break: { inline: true, group: "inline", selectable: false, parseDOM: [{ tag: "br" }], toDOM: () => ["br"], leafText: () => "\n" },
};

const byWeight = (value: string) => (/^(bold(er)?|[6-9]\d{2})$/.test(value) ? null : false);

export const kbSchema = new Schema({
  nodes,
  marks: {
    link: {
      attrs: { href: {}, title: { default: null } },
      inclusive: false,
      parseDOM: [
        {
          tag: "a[href]",
          getAttrs: (dom) => {
            // Una dirección que no se abre (`docs/guia.md`) se enseña como «#», pero al cortar y pegar vuelve la escrita.
            const own = dom.getAttribute("data-kb-href");
            const href = own ?? dom.getAttribute("href") ?? "";
            return own !== null || isSafeKbUrl(href) ? { href, title: dom.getAttribute("title") } : false;
          },
        },
      ],
      toDOM: (mark) => ["a", { ...(isSafeKbUrl(mark.attrs.href) ? { href: mark.attrs.href } : { href: "#", "data-kb-href": mark.attrs.href }), ...(mark.attrs.title ? { title: mark.attrs.title } : {}) }, 0],
    },
    strong: {
      // Google Docs envuelve todo lo copiado en un `<b>` que no es negrita.
      parseDOM: [
        { tag: "strong" },
        { tag: "b", getAttrs: (dom) => (/^(normal|400)$/.test(dom.style.fontWeight) ? false : null) },
        { style: "font-weight=400", clearMark: (mark) => mark.type.name === "strong" },
        { style: "font-weight", getAttrs: byWeight },
      ],
      toDOM: () => ["strong", 0],
    },
    em: { parseDOM: [{ tag: "em" }, { tag: "i" }, { style: "font-style=italic" }], toDOM: () => ["em", 0] },
    strike: {
      parseDOM: [{ tag: "del" }, { tag: "s" }, { tag: "strike" }, { style: "text-decoration", getAttrs: (value) => (/line-through/.test(value) ? null : false) }],
      toDOM: () => ["del", 0],
    },
    code: { parseDOM: [{ tag: "code" }], toDOM: () => ["code", 0] },
  },
});
