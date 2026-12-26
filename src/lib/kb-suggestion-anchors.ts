import { buildMarkdownIndex, compactText, findAll, indexAtOffset, isLostAnchor, nearest, type MarkdownIndex } from "./kb-markdown-index.ts";

export type AnchorSuggestion = {
  id: string;
  selectedText: string | null;
  startOffset: number | null;
};

type TextSlice = {
  node: Text;
  start: number;
  end: number;
};

/** Los gráficos y diagramas no cuentan: sus letras son del dibujo, no del texto (`kb-markdown-index.ts`). */
const inVisual = (node: Node) => Boolean(node.parentElement?.closest(".kb-visual"));

/** Letras de la pantalla, sin espacios, con el nodo donde está cada una. */
function collectChars(root: HTMLElement): { chars: string; nodes: Text[]; offsets: number[] } {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const chars: string[] = [];
  const nodes: Text[] = [];
  const offsets: number[] = [];
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (inVisual(node)) continue;
    for (let i = 0; i < node.data.length; i++) {
      if (/\s/.test(node.data[i])) continue;
      chars.push(node.data[i]);
      nodes.push(node);
      offsets.push(i);
    }
  }
  return { chars: chars.join(""), nodes, offsets };
}

function findTextRangeInProse(proseEl: HTMLElement, selectedText: string, hint: number): Range | null {
  const { chars, nodes, offsets } = collectChars(proseEl);
  // Las sugerencias antiguas podían guardar también las marcas de formato.
  for (const needle of [compactText(selectedText), compactText(selectedText).replace(/[*_`~]/g, "")]) {
    const found = findAll(chars, needle);
    if (found.length === 0) continue;
    const from = nearest(found, hint);
    const last = from + needle.length - 1;
    const range = document.createRange();
    range.setStart(nodes[from], offsets[from]);
    range.setEnd(nodes[last], offsets[last] + 1);
    return range;
  }
  return null;
}

export type ProseSelection = { text: string; startOffset: number | null };

/** Lo que la persona tiene seleccionado dentro del documento, con su sitio exacto en el Markdown. */
export function readProseSelection(proseEl: HTMLElement, selection: Selection | null, index: MarkdownIndex | null): (ProseSelection & { range: Range }) | null {
  if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null;
  const original = selection.getRangeAt(0);
  if (!original.intersectsNode(proseEl)) return null;
  // Tres clics llegan hasta el bloque siguiente: se recorta a lo que está dentro del documento.
  const range = original.cloneRange();
  if (!proseEl.contains(range.startContainer)) range.setStart(proseEl, 0);
  if (!proseEl.contains(range.endContainer)) range.setEnd(proseEl, proseEl.childNodes.length);
  const visible = visibleText(range);
  const needle = compactText(visible);
  if (!needle) return null;

  const lead = document.createRange();
  lead.setStart(proseEl, 0);
  lead.setEnd(range.startContainer, range.startOffset);
  const position = compactText(visibleText(lead)).length;
  const found = index ? findAll(index.chars, needle) : [];
  const shown = selection.toString().trim();
  return {
    text: compactText(shown) === needle ? shown : visible.trim(),
    startOffset: index && found.length > 0 ? index.start[nearest(found, position)] : null,
    range,
  };
}

function getWalkerRoot(range: Range): Node {
  const ca = range.commonAncestorContainer;
  if (ca.nodeType === Node.TEXT_NODE) return ca.parentNode!;
  return ca;
}

/** Lo que se lee en ese trozo, sin los dibujos. */
const visibleText = (range: Range) => getTextSlicesInRange(range).map(({ node, start, end }) => node.data.slice(start, end)).join("");

function getTextSlicesInRange(range: Range): TextSlice[] {
  const slices: TextSlice[] = [];
  const root = getWalkerRoot(range);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      return range.intersectsNode(node) && !inVisual(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });

  let textNode = walker.nextNode() as Text | null;
  while (textNode) {
    let start = 0;
    let end = textNode.length;
    if (range.startContainer === textNode) start = range.startOffset;
    if (range.endContainer === textNode) end = range.endOffset;
    slices.push({ node: textNode, start, end });
    textNode = walker.nextNode() as Text | null;
  }

  return slices;
}

function wrapTextSlice(node: Text, start: number, end: number, suggestionId: string): HTMLElement | null {
  const subRange = document.createRange();
  subRange.setStart(node, start);
  subRange.setEnd(node, end);
  const mark = document.createElement("mark");
  mark.className = "kb-suggestion-anchor";
  mark.setAttribute("data-suggestion-id", suggestionId);
  try {
    subRange.surroundContents(mark);
    return mark;
  } catch {
    return null;
  }
}

export function clearHighlights(proseEl: HTMLElement): void {
  proseEl.querySelectorAll("mark[data-suggestion-id]").forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    while (mark.firstChild) {
      parent.insertBefore(mark.firstChild, mark);
    }
    parent.removeChild(mark);
  });
  proseEl.normalize();
}

export function wrapRangeWithHighlight(range: Range, suggestionId: string): HTMLElement | null {
  try {
    const mark = document.createElement("mark");
    mark.className = "kb-suggestion-anchor";
    mark.setAttribute("data-suggestion-id", suggestionId);
    range.surroundContents(mark);
    return mark;
  } catch {
    // Los saltos entre bloques no se marcan: un <mark> suelto dentro de una lista o una tabla la rompe.
    const slices = getTextSlicesInRange(range).filter(({ node, start, end }) => node.data.slice(start, end).trim());
    if (slices.length === 0) return null;

    let firstMark: HTMLElement | null = null;
    for (let i = slices.length - 1; i >= 0; i--) {
      const mark = wrapTextSlice(slices[i].node, slices[i].start, slices[i].end, suggestionId);
      if (mark && !firstMark) firstMark = mark;
    }
    return firstMark;
  }
}

export function getAnchorElements(suggestionId: string, root?: ParentNode): HTMLElement[] {
  const scope = root ?? document;
  return Array.from(
    scope.querySelectorAll(`mark[data-suggestion-id="${CSS.escape(suggestionId)}"]`)
  ) as HTMLElement[];
}

export function getAnchorElement(suggestionId: string, root?: ParentNode): HTMLElement | null {
  return getAnchorElements(suggestionId, root)[0] ?? null;
}

export function getAnchorBoundingRect(suggestionId: string, root?: ParentNode): DOMRect | null {
  const marks = getAnchorElements(suggestionId, root);
  if (marks.length === 0) return null;

  let top = Infinity;
  let left = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;

  for (const el of marks) {
    const r = el.getBoundingClientRect();
    top = Math.min(top, r.top);
    left = Math.min(left, r.left);
    right = Math.max(right, r.right);
    bottom = Math.max(bottom, r.bottom);
  }

  return new DOMRect(left, top, right - left, bottom - top);
}

export function getAnchorRect(suggestionId: string, root?: ParentNode): DOMRect | null {
  return getAnchorBoundingRect(suggestionId, root);
}

export type ApplyHighlightsResult = {
  anchoredIds: Set<string>;
  missingIds: Set<string>;
};

export function applySuggestionHighlights(
  proseEl: HTMLElement,
  suggestions: AnchorSuggestion[],
  onMarkClick?: (suggestionId: string) => void,
  markdownContent?: string
): ApplyHighlightsResult {
  clearHighlights(proseEl);

  const anchoredIds = new Set<string>();
  const missingIds = new Set<string>();

  const index = markdownContent != null ? buildMarkdownIndex(markdownContent) : null;
  const withText = suggestions.filter((s) => s.selectedText?.trim());
  const sorted = [...withText].sort((a, b) => (b.startOffset ?? 0) - (a.startOffset ?? 0));

  for (const suggestion of sorted) {
    // Su texto cambió: marcar otro igual señalaría la frase equivocada.
    const range = isLostAnchor(suggestion.startOffset) ? null : findTextRangeInProse(proseEl, suggestion.selectedText!, index && suggestion.startOffset != null ? indexAtOffset(index, suggestion.startOffset) : 0);
    if (!range) {
      missingIds.add(suggestion.id);
      continue;
    }

    const mark = wrapRangeWithHighlight(range, suggestion.id);
    if (!mark) {
      missingIds.add(suggestion.id);
      continue;
    }

    if (onMarkClick) {
      const handler = (e: Event) => {
        e.stopPropagation();
        onMarkClick(suggestion.id);
      };
      getAnchorElements(suggestion.id, proseEl).forEach((el) => {
        el.addEventListener("click", handler);
      });
    }
    anchoredIds.add(suggestion.id);
  }

  return { anchoredIds, missingIds };
}

export function scrollAnchorIntoView(suggestionId: string, root?: ParentNode): void {
  const el = getAnchorElement(suggestionId, root);
  el?.scrollIntoView({ block: "center", behavior: "smooth" });
}
