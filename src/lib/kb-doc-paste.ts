import { Fragment, Slice, type Node as PMNode } from "prosemirror-model";
import { kbSchema } from "./kb-doc-schema.ts";
import { readKbDoc } from "./kb-doc-markdown.ts";
import { kbImageId } from "./kb-image.ts";

/** Lo que llega de Google Docs, Word o Notion, arreglado para que el editor lo entienda. */

const BLOCK_TAGS = "p,div,ul,ol,li,h1,h2,h3,h4,h5,h6,blockquote,pre,table,tr,td,th,section,article";

function unwrap(element: Element) {
  element.replaceWith(...element.childNodes);
}

/** Word no manda listas: manda párrafos con un punto dibujado delante. */
function wordLists(doc: Document) {
  const isItem = (element: Element | null): element is HTMLElement => /mso-list:\s*l\d+\s+level\d/i.test(element?.getAttribute("style") ?? "");
  for (const first of [...doc.querySelectorAll("p,h1,h2,h3,h4,h5,h6")]) {
    if (!first.isConnected || !isItem(first)) continue;
    const items: HTMLElement[] = [];
    for (let next: Element | null = first; isItem(next); next = next.nextElementSibling) items.push(next);
    const open: { level: number; list: Element }[] = [];
    const roots: Element[] = [];
    for (const item of items) {
      const level = Number(/level(\d)/i.exec(item.getAttribute("style")!)![1]);
      const marker = [...item.querySelectorAll("span")].find((span) => /mso-list:\s*ignore/i.test(span.getAttribute("style") ?? ""));
      const tag = /^\s*(\d+|[a-z]{1,4})[.)]/i.test(marker?.textContent ?? "") ? "ol" : "ul";
      marker?.remove();
      while (open.length && (open.at(-1)!.level > level || (open.at(-1)!.level === level && open.at(-1)!.list.localName !== tag))) open.pop();
      if (open.at(-1)?.level !== level) {
        const list = doc.createElement(tag);
        const parent = open.at(-1)?.list.lastElementChild;
        if (parent) parent.append(list);
        else roots.push(list);
        open.push({ level, list });
      }
      const li = doc.createElement("li");
      const line = doc.createElement("p");
      line.append(...item.childNodes);
      li.append(line);
      open.at(-1)!.list.append(li);
    }
    first.before(...roots);
    items.forEach((item) => item.remove());
  }
}

/** Una celda de Markdown es una sola línea, sin celdas unidas. */
function flatTables(doc: Document) {
  for (const cell of doc.querySelectorAll("td,th")) {
    cell.querySelectorAll("br").forEach((br) => br.replaceWith(" "));
    cell.querySelectorAll("li").forEach((li) => li.prepend("• "));
    for (const block of [...cell.querySelectorAll(BLOCK_TAGS)].reverse()) {
      block.before(" ");
      block.after(" ");
      unwrap(block);
    }
  }
  for (const table of doc.querySelectorAll("table")) {
    table.querySelectorAll("colgroup,col").forEach((element) => element.remove());
    const caption = table.querySelector("caption");
    if (caption) {
      const line = doc.createElement("p");
      line.append(...caption.childNodes);
      table.before(line);
      caption.remove();
    }
    const rows = [...table.rows];
    rows.forEach((row, r) => {
      for (let c = 0; c < row.cells.length; c++) {
        const cell = row.cells[c];
        const wide = Math.min(Math.max(cell.colSpan || 1, 1), 50);
        const tall = Math.min(Math.max(cell.rowSpan || 1, 1), rows.length - r);
        cell.removeAttribute("colspan");
        cell.removeAttribute("rowspan");
        for (let i = 1; i < wide; i++) cell.after(doc.createElement("td"));
        for (let down = 1; down < tall; down++) for (let i = 0; i < wide; i++) rows[r + down].insertBefore(doc.createElement("td"), rows[r + down].cells[c] ?? null);
      }
    });
  }
}

export function cleanPastedHtml(html: string, parse = (text: string) => new DOMParser().parseFromString(text, "text/html")): { html: string; droppedImages: number } {
  // Copiado del propio editor: ya viene bien.
  if (/data-pm-slice/.test(html)) return { html, droppedImages: 0 };
  const doc = parse(html);
  doc.querySelectorAll("style,script,meta,link,title,noscript,br.Apple-interchange-newline").forEach((element) => element.remove());
  // Esas marcas solo valen en lo copiado de la hoja.
  for (const name of ["data-kb-href", "data-kb-src"]) doc.querySelectorAll(`[${name}]`).forEach((element) => element.removeAttribute(name));
  doc.querySelectorAll<HTMLElement>("b").forEach((b) => /font-weight:\s*(normal|400)/i.test(b.getAttribute("style") ?? "") && unwrap(b));
  wordLists(doc);
  doc.querySelectorAll("p.MsoTitle").forEach((p) => {
    const title = doc.createElement("h1");
    title.append(...p.childNodes);
    p.replaceWith(title);
  });
  // Google Docs pone las listas de dentro al lado del punto, no dentro.
  for (const nested of doc.querySelectorAll("ul > ul, ul > ol, ol > ul, ol > ol")) {
    const item = nested.previousElementSibling;
    if (item?.localName === "li") item.append(nested);
    else unwrap(nested);
  }
  // Un título ya va en negrita.
  doc.querySelectorAll<HTMLElement>("h1,h2,h3,h4,h5,h6").forEach((heading) => {
    heading.querySelectorAll("b,strong").forEach(unwrap);
    for (const element of [heading, ...heading.querySelectorAll<HTMLElement>("[style]")]) element.style.removeProperty("font-weight");
  });
  // Notion escribe las tareas como texto: «[ ] algo».
  doc.querySelectorAll("li").forEach((li) => {
    const walker = doc.createTreeWalker(li, 4);
    const text = walker.nextNode() as Text | null;
    const task = /^\s*\[( |x)\]\s+/i.exec(text?.data ?? "");
    if (!text || !task) return;
    text.data = text.data.slice(task[0].length);
    li.setAttribute("data-checked", String(task[1] !== " "));
  });
  doc.querySelectorAll<HTMLElement>("pre").forEach((pre) => {
    const lang = /language-([\w+#-]+)/.exec(`${pre.className} ${pre.querySelector("code")?.className ?? ""}`)?.[1];
    if (lang) pre.setAttribute("data-lang", lang);
  });
  let droppedImages = 0;
  doc.querySelectorAll("img").forEach((img) => {
    const src = img.getAttribute("src") ?? "";
    if (/^https?:\/\//i.test(src) || kbImageId(src)) return;
    // La casilla que dibuja Google Docs no es una imagen de la persona.
    if (!img.closest('[role="checkbox"], [aria-checked]')) droppedImages++;
    img.remove();
  });
  flatTables(doc);
  return { html: doc.body.innerHTML, droppedImages };
}

const LOOKS_LIKE_MARKDOWN = /(?:^|\n) {0,3}(?:#{1,6}\s+\S|[-*+]\s+\S|\d{1,9}[.)]\s+\S|>\s+\S|```|\|.+\|\s*\n)|\*\*[^*\s][^*\n]*\*\*|\[[^\]\n]+\]\([^)\s]+\)/;

/** Texto sin formato: si es Markdown se convierte; si no, o si se pidió pegar sin formato (`plain`), cada renglón se queda como está. */
export function pastedTextSlice(text: string, plain = false): Slice {
  const clean = text.replace(/\r\n?/g, "\n");
  let blocks: readonly PMNode[];
  if (!plain && LOOKS_LIKE_MARKDOWN.test(clean)) blocks = readKbDoc(clean).doc.children;
  else {
    blocks = clean.split(/\n{2,}/).map((part) => {
      const inline = part.split("\n").flatMap((line, i) => [...(i ? [kbSchema.nodes.hard_break.create()] : []), ...(line ? [kbSchema.text(line)] : [])]);
      return kbSchema.nodes.paragraph.create(null, inline);
    });
  }
  const isText = (node: PMNode | undefined) => node?.type === kbSchema.nodes.paragraph;
  return new Slice(Fragment.from(blocks), isText(blocks[0]) ? 1 : 0, isText(blocks.at(-1)) ? 1 : 0);
}

/** Lo pegado, en una sola línea: para una celda. */
export function flatSlice(slice: Slice): Fragment {
  const out: PMNode[] = [];
  const space = () => {
    if (out.length) out.push(kbSchema.text(" "));
  };
  const add = (node: PMNode) => {
    if (node.type === kbSchema.nodes.hard_break) space();
    else if (node.isInline) out.push(node.isText ? kbSchema.text(node.text!.replace(/\s*\n\s*/g, " "), node.marks) : node);
    else if (node.isTextblock) {
      space();
      node.forEach(add);
    } else node.forEach(add);
  };
  slice.content.forEach(add);
  return Fragment.from(out);
}
