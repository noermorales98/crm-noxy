import { chainCommands, createParagraphNear, exitCode, joinTextblockBackward, lift, liftEmptyBlock, newlineInCode, setBlockType, splitBlock, toggleMark, wrapIn } from "prosemirror-commands";
import { redo, undo } from "prosemirror-history";
import { InputRule, inputRules, textblockTypeInputRule, undoInputRule, wrappingInputRule } from "prosemirror-inputrules";
import type { Mark, MarkType, Node as PMNode, NodeType, ResolvedPos } from "prosemirror-model";
import { liftListItem, sinkListItem, splitListItem, wrapInList } from "prosemirror-schema-list";
import { Plugin, NodeSelection, Selection, TextSelection, type Command, type EditorState, type Transaction } from "prosemirror-state";
import { addRowAfter, goToNextCell, isInTable, selectedRect } from "prosemirror-tables";
import type { KbCalloutKind } from "./kb-callout.ts";
import { kbSchema, normalizeKbUrl } from "./kb-doc-schema.ts";
import { KB_VISUAL_LANG, readKbVisual, writeKbVisual, type KbVisual } from "./kb-visual.ts";

/** Órdenes del editor de Docs. No tocan la pantalla: reciben el estado y devuelven el cambio. */

const { nodes: N, marks: M } = kbSchema;

export type KbBlockKind = "text" | "h1" | "h2" | "h3";
export type KbListKind = "bullet" | "ordered" | "task";

/** Varias órdenes seguidas como un solo cambio, que se deshace de una vez. */
export function chain(...commands: Command[]): Command {
  return (state, dispatch) => {
    const tr = state.tr;
    let current = state;
    for (const command of commands) {
      let step: Transaction | null = null;
      if (!command(current, (next) => (step = next)) || !step) return false;
      (step as Transaction).steps.forEach((s) => tr.step(s));
      current = current.apply(step);
    }
    if (dispatch) dispatch(tr.setSelection(Selection.fromJSON(tr.doc, current.selection.toJSON())).scrollIntoView());
    return true;
  };
}

function closest($pos: ResolvedPos, match: (node: PMNode) => boolean): { node: PMNode; pos: number; depth: number } | null {
  for (let depth = $pos.depth; depth > 0; depth--) if (match($pos.node(depth))) return { node: $pos.node(depth), pos: $pos.before(depth), depth };
  return null;
}
const isListNode = (node: PMNode) => node.type === N.bullet_list || node.type === N.ordered_list;

const BLOCKS: Record<KbBlockKind, [NodeType, { level: number } | null]> = {
  text: [N.paragraph, null],
  h1: [N.heading, { level: 1 }],
  h2: [N.heading, { level: 2 }],
  h3: [N.heading, { level: 3 }],
};
export const setBlock = (kind: KbBlockKind): Command => setBlockType(BLOCKS[kind][0], BLOCKS[kind][1]);

export type KbActive = {
  strong: boolean;
  em: boolean;
  strike: boolean;
  code: boolean;
  link: { from: number; to: number; href: string } | null;
  /** Estilo del bloque; `null` si no es ni texto ni uno de los tres títulos del menú. */
  block: KbBlockKind | null;
  list: KbListKind | null;
  quote: boolean;
  callout: KbCalloutKind | null;
  inTable: boolean;
  /** El gráfico o diagrama elegido. */
  visual: { pos: number; visual: KbVisual } | null;
  image: { pos: number; alt: string } | null;
};

const hasMark = (state: EditorState, type: MarkType) => {
  const { from, to, empty, $from } = state.selection;
  return empty ? Boolean(type.isInSet(state.storedMarks ?? $from.marks())) : state.doc.rangeHasMark(from, to, type);
};

export function linkAt(state: EditorState): KbActive["link"] {
  const { $from } = state.selection;
  if (!$from.parent.isTextblock) return null;
  let found: KbActive["link"] = null;
  let run: { from: number; to: number; mark: Mark } | null = null;
  const base = $from.start();
  $from.parent.forEach((child, offset) => {
    const mark = M.link.isInSet(child.marks);
    if (mark && run?.mark.eq(mark) && run.to === base + offset) run.to += child.nodeSize;
    else run = mark ? { from: base + offset, to: base + offset + child.nodeSize, mark } : null;
    if (run && $from.pos >= run.from && $from.pos <= run.to) found = { from: run.from, to: run.to, href: run.mark.attrs.href };
  });
  return found;
}

export function activeFormats(state: EditorState): KbActive {
  const { $from } = state.selection;
  const item = closest($from, (node) => node.type === N.list_item);
  const list = closest($from, isListNode);
  const node = "node" in state.selection ? (state.selection.node as PMNode) : null;
  const visual = node?.type === N.visual ? readKbVisual(node.attrs.lang, node.attrs.source) : null;
  const { parent } = $from;
  return {
    strong: hasMark(state, M.strong),
    em: hasMark(state, M.em),
    strike: hasMark(state, M.strike),
    code: hasMark(state, M.code),
    link: linkAt(state),
    block: parent.type === N.paragraph ? "text" : parent.type === N.heading && parent.attrs.level <= 3 ? (`h${parent.attrs.level}` as KbBlockKind) : null,
    list: !list ? null : list.node.type === N.ordered_list ? "ordered" : item && item.node.attrs.checked !== null ? "task" : "bullet",
    quote: closest($from, (n) => n.type === N.blockquote) !== null,
    callout: closest($from, (n) => n.type === N.callout)?.node.attrs.kind ?? null,
    inTable: isInTable(state),
    visual: visual && { pos: state.selection.from, visual },
    image: node?.type === N.image ? { pos: state.selection.from, alt: node.attrs.alt } : null,
  };
}

const wrapList = (kind: KbListKind): Command => (state, dispatch) =>
  wrapInList(kind === "ordered" ? N.ordered_list : N.bullet_list)(state, dispatch && ((tr) => {
    if (kind === "task") {
      const { from, to } = tr.selection;
      tr.doc.nodesBetween(from, to, (node, pos) => {
        if (node.type === N.list_item) tr.setNodeAttribute(pos, "checked", false);
      });
    }
    dispatch(tr);
  }));

/** Pone, cambia o quita la lista donde está el cursor. */
export const toggleList = (kind: KbListKind): Command => (state, dispatch) => {
  const list = closest(state.selection.$from, isListNode);
  if (!list) return wrapList(kind)(state, dispatch) || chain(setBlock("text"), wrapList(kind))(state, dispatch);
  if (activeFormats(state).list === kind) return liftListItem(N.list_item)(state, dispatch);
  if (dispatch) {
    const ordered = kind === "ordered";
    const tr = state.tr.setNodeMarkup(list.pos, ordered ? N.ordered_list : N.bullet_list, ordered ? { start: 1, spread: list.node.attrs.spread } : { spread: list.node.attrs.spread });
    list.node.forEach((item, offset) => tr.setNodeAttribute(list.pos + 1 + offset, "checked", kind === "task" ? (item.attrs.checked ?? false) : null));
    dispatch(tr.scrollIntoView());
  }
  return true;
};

export const toggleQuote: Command = (state, dispatch) => {
  const quote = closest(state.selection.$from, (node) => node.type === N.blockquote);
  return quote ? lift(state, dispatch) : wrapIn(N.blockquote)(state, dispatch);
};

/** Pone el recuadro, le cambia la clase o, con `null`, lo quita y deja su texto. */
export const setCallout = (kind: KbCalloutKind | null): Command => (state, dispatch) => {
  const callout = closest(state.selection.$from, (node) => node.type === N.callout);
  if (!callout) return kind !== null && wrapIn(N.callout, { kind })(state, dispatch);
  if (dispatch) {
    const tr = state.tr;
    if (kind) tr.setNodeAttribute(callout.pos, "kind", kind);
    else tr.replaceWith(callout.pos, callout.pos + callout.node.nodeSize, callout.node.content).setSelection(TextSelection.near(tr.doc.resolve(state.selection.from - 1)));
    dispatch(tr.scrollIntoView());
  }
  return true;
};

/** Desde el menú: solo donde aún no hay recuadro. */
export const insertCallout: Command = (state, dispatch) => activeFormats(state).callout === null && setCallout("NOTE")(state, dispatch);

/** Un bloque nuevo: en el sitio del párrafo vacío o debajo del actual. */
const insertBlock = (make: () => PMNode, cursorInside = false): Command => (state, dispatch) => {
  const { $from } = state.selection;
  if (isInTable(state)) return false;
  const depth = $from.parent.isTextblock ? $from.depth : null;
  const node = make();
  const container = depth === null ? $from.parent : $from.node(depth - 1);
  const index = depth === null ? $from.index() : $from.index(depth - 1);
  const empty = depth !== null && $from.parent.content.size === 0 && container.canReplaceWith(index, index + 1, node.type);
  if (!empty && !container.canReplaceWith(index + 1, index + 1, node.type)) return false;
  if (dispatch) {
    const tr = state.tr;
    const from = depth === null ? state.selection.to : empty ? $from.before(depth) : $from.after(depth);
    if (empty) tr.replaceWith(from, $from.after(depth!), node);
    else tr.insert(from, node);
    const after = from + node.nodeSize;
    if (cursorInside) tr.setSelection(Selection.near(tr.doc.resolve(from + 1)));
    else {
      if (!tr.doc.resolve(after).nodeAfter) tr.insert(after, N.paragraph.create());
      tr.setSelection(Selection.near(tr.doc.resolve(after)));
    }
    dispatch(tr.scrollIntoView());
  }
  return true;
};

export const newTable = (rows = 3, columns = 3) =>
  N.table.create(null, Array.from({ length: rows }, (_, r) => N.table_row.create(null, Array.from({ length: columns }, () => (r === 0 ? N.table_header : N.table_cell).create()))));
export const insertTable = insertBlock(() => newTable(), true);
export const insertRule = insertBlock(() => N.horizontal_rule.create());
export const insertCodeBlock = insertBlock(() => N.code_block.create(), true);

/** Pone un gráfico o un diagrama nuevo o, con `at`, cambia el que hay ahí. */
export const putVisual = (visual: KbVisual, at: number | null): Command => (state, dispatch) => {
  const attrs = { lang: KB_VISUAL_LANG[visual.kind], source: writeKbVisual(visual) };
  if (at === null) return insertBlock(() => N.visual.create(attrs))(state, dispatch);
  if (state.doc.nodeAt(at)?.type !== N.visual) return false;
  if (dispatch) {
    const tr = state.tr.setNodeMarkup(at, null, attrs);
    dispatch(tr.setSelection(NodeSelection.create(tr.doc, at)));
  }
  return true;
};

/** Una imagen o un icono donde está el cursor. */
export const insertInline = (node: PMNode): Command => (state, dispatch) => {
  const { $from, $to } = state.selection;
  if (!$from.parent.isTextblock || !$from.parent.canReplaceWith($from.index(), $to.sameParent($from) ? $to.index() : $from.index(), node.type)) return false;
  dispatch?.(state.tr.replaceSelectionWith(node, false).scrollIntoView());
  return true;
};

/** Enlaza lo elegido, cambia el enlace del cursor o, sin nada elegido, escribe `text` ya enlazado. */
export const setLink = (href: string, text: string): Command => (state, dispatch) => {
  const url = normalizeKbUrl(href);
  if (!url || state.selection.$from.parent.type === N.code_block) return false;
  const mark = M.link.create({ href: url });
  const current = linkAt(state);
  const { empty, from, to } = state.selection;
  if (dispatch) {
    const tr = state.tr;
    if (current && empty) tr.removeMark(current.from, current.to, M.link).addMark(current.from, current.to, mark);
    else if (!empty) tr.removeMark(from, to, M.link).addMark(from, to, mark);
    else tr.replaceSelectionWith(kbSchema.text(text.trim() || url.replace(/^(https?:\/\/|mailto:)/, ""), mark.addToSet(state.selection.$from.marks())), false);
    dispatch(tr.scrollIntoView());
  }
  return true;
};
export const removeLink: Command = (state, dispatch) => {
  const link = linkAt(state);
  if (!link) return false;
  dispatch?.(state.tr.removeMark(link.from, link.to, M.link));
  return true;
};

// ─── Reglas que mantienen el documento escribible en Markdown ──────────────────

/** En Markdown la primera fila es siempre la cabecera, y la alineación es de toda la columna. */
export function tidyTables(state: EditorState): Transaction | null {
  const tr = state.tr;
  state.doc.descendants((table, pos) => {
    if (table.type !== N.table) return !table.isTextblock;
    const align = table.firstChild?.children.map((cell) => cell.attrs.align) ?? [];
    table.forEach((row, rowOffset, r) => {
      row.forEach((cell, cellOffset, c) => {
        const type = r === 0 ? N.table_header : N.table_cell;
        const wanted = align[c] ?? null;
        if (cell.type !== type || cell.attrs.align !== wanted) tr.setNodeMarkup(pos + rowOffset + cellOffset + 2, type, { ...cell.attrs, align: wanted });
      });
    });
    return false;
  });
  return tr.docChanged ? tr : null;
}
/** Siempre hay un renglón al final para seguir escribiendo tras una tabla o una imagen. Vacío, no se guarda. */
export function withLastLine(state: EditorState): Transaction | null {
  return state.doc.lastChild?.type === N.paragraph ? null : state.tr.insert(state.doc.content.size, N.paragraph.create());
}
export const kbShapePlugin = () =>
  new Plugin({
    appendTransaction: (transactions, _before, state) => (transactions.some((tr) => tr.docChanged) ? (tidyTables(state) ?? withLastLine(state)) : null),
  });

// ─── Atajos al escribir ───────────────────────────────────────────────────────

const markRule = (pattern: RegExp, type: MarkType) =>
  new InputRule(pattern, (state, match, start, end) => {
    const [, whole, inner] = match;
    const from = start + match[0].indexOf(whole);
    if (!state.doc.resolve(from).parent.type.allowsMarkType(type)) return null;
    const open = whole.indexOf(inner);
    const marks = type.create().addToSet(state.doc.resolve(from + open + 1).marks());
    return state.tr.replaceWith(from, end, kbSchema.text(inner, marks)).removeStoredMark(type);
  });

const taskRule = new InputRule(/^\[( |x|X)?\]\s$/, (state, match, start, end) => {
  const checked = match[1]?.toLowerCase() === "x";
  const $start = state.doc.resolve(start);
  const item = closest($start, (node) => node.type === N.list_item);
  if ($start.parent.type !== N.paragraph) return null;
  if (item && item.depth === $start.depth - 1 && $start.index(item.depth) === 0) return state.tr.delete(start, end).setNodeAttribute(item.pos, "checked", checked);
  const cleared = state.apply(state.tr.delete(start, end));
  const tr = state.tr.delete(start, end);
  let ok = false;
  wrapList("task")(cleared, (next) => {
    next.steps.forEach((step) => tr.step(step));
    ok = true;
  });
  return ok ? tr : null;
});

const urlRule = new InputRule(/(?:^|[\s(])((?:https?:\/\/|www\.)[^\s<>]+[^\s<>.,;:!?)"'»])([.,;:!?)"'»]*\s)$/i, (state, match, start, end) => {
  const href = normalizeKbUrl(match[1]);
  const from = start + match[0].indexOf(match[1]);
  const to = from + match[1].length;
  if (!href || state.doc.rangeHasMark(from, to, M.link) || !state.doc.resolve(from).parent.type.allowsMarkType(M.link)) return null;
  return state.tr.insertText(match[2].slice(-1), end).addMark(from, to, M.link.create({ href }));
});

export const kbInputRules = () =>
  inputRules({
    rules: [
      textblockTypeInputRule(/^(#{1,6})\s$/, N.heading, (match) => ({ level: match[1].length })),
      textblockTypeInputRule(/^```$/, N.code_block),
      wrappingInputRule(/^\s*[-*+]\s$/, N.bullet_list),
      wrappingInputRule(/^(\d{1,9})[.)]\s$/, N.ordered_list, (match) => ({ start: Number(match[1]) }), (match, node) => node.childCount + node.attrs.start === Number(match[1])),
      wrappingInputRule(/^>\s$/, N.blockquote),
      taskRule,
      new InputRule(/^---$/, (state, _match, start) => {
        const $start = state.doc.resolve(start);
        if ($start.parent.type !== N.paragraph || !$start.node(-1).canReplaceWith($start.index(-1), $start.index(-1), N.horizontal_rule)) return null;
        const tr = state.tr.delete($start.start(), $start.end());
        return tr.insert($start.before(), N.horizontal_rule.create());
      }),
      markRule(/(?:^|[\s(«"'])(\*\*([^*\s](?:[^*]*[^*\s])?)\*\*)$/, M.strong),
      markRule(/(?:^|[\s(«"'])(\*([^*\s](?:[^*]*[^*\s])?)\*)$/, M.em),
      markRule(/(?:^|[\s(«"'])(~~([^~\s](?:[^~]*[^~\s])?)~~)$/, M.strike),
      markRule(/(?:^|[\s(«"'])(`([^`]+)`)$/, M.code),
      urlRule,
    ],
  });

// ─── Teclado ──────────────────────────────────────────────────────────────────

const atStart = (state: EditorState) => state.selection.empty && state.selection.$from.parentOffset === 0;
const cellEdge = (side: "start" | "end"): Command => (state) => {
  // Una celda no se junta con su vecina al borrar desde el borde.
  const { $from, empty } = state.selection;
  return empty && isInTable(state) && $from.parentOffset === (side === "start" ? 0 : $from.parent.content.size);
};

/** Intro en una tabla baja a la celda de abajo; en la última fila sale de la tabla. */
const enterInTable: Command = (state, dispatch) => {
  if (!isInTable(state)) return false;
  if (dispatch) {
    const rect = selectedRect(state);
    const tr = state.tr;
    if (rect.bottom < rect.map.height) tr.setSelection(Selection.near(tr.doc.resolve(rect.tableStart + rect.map.positionAt(rect.bottom, rect.left, rect.table) + 1)));
    else {
      const after = rect.tableStart + rect.table.nodeSize - 1;
      if (tr.doc.resolve(after).nodeAfter?.type !== N.paragraph) tr.insert(after, N.paragraph.create());
      tr.setSelection(TextSelection.create(tr.doc, after + 1));
    }
    dispatch(tr.scrollIntoView());
  }
  return true;
};
const tabInTable: Command = (state, dispatch) => {
  if (!isInTable(state)) return false;
  if (goToNextCell(1)(state, dispatch)) return true;
  return chain(addRowAfter, goToNextCell(1))(state, dispatch);
};
const splitItem: Command = (state, dispatch) => {
  const item = closest(state.selection.$from, (node) => node.type === N.list_item);
  if (!item) return false;
  return splitListItem(N.list_item, { spread: item.node.attrs.spread, checked: item.node.attrs.checked === null ? null : false })(state, dispatch);
};
const hardBreak: Command = (state, dispatch) => {
  if (newlineInCode(state, dispatch)) return true;
  if (state.selection.$from.parent.type !== N.paragraph) return true;
  dispatch?.(state.tr.replaceSelectionWith(N.hard_break.create()).scrollIntoView());
  return true;
};
const plainAtStart: Command = (state, dispatch) => {
  const { parent } = state.selection.$from;
  return atStart(state) && (parent.type === N.heading || (parent.type === N.code_block && parent.content.size === 0)) ? setBlock("text")(state, dispatch) : false;
};
const liftAtStart: Command = (state, dispatch) => {
  const { $from } = state.selection;
  if (!atStart(state)) return false;
  const item = closest($from, (node) => node.type === N.list_item);
  if (!item || item.depth !== $from.depth - 1 || $from.index(item.depth) !== 0) return false;
  return liftListItem(N.list_item)(state, dispatch);
};
const indentCode: Command = (state, dispatch) => {
  if (!state.selection.$from.parent.type.spec.code) return false;
  dispatch?.(state.tr.insertText("  "));
  return true;
};

/** Junto a un gráfico, un diagrama o un bloque que la hoja no sabe editar, borrar primero lo elige: así nadie lo pierde de un toque sin verlo. */
const selectRawBeside = (side: -1 | 1): Command => (state, dispatch) => {
  const { $from, empty } = state.selection;
  if (!empty || !$from.parent.isTextblock || $from.parentOffset !== (side < 0 ? 0 : $from.parent.content.size)) return false;
  for (let depth = $from.depth; depth > 0; depth--) {
    const $edge = state.doc.resolve(side < 0 ? $from.before(depth) : $from.after(depth));
    const beside = side < 0 ? $edge.nodeBefore : $edge.nodeAfter;
    if (!beside) continue;
    if (beside.type !== N.raw_block && beside.type !== N.visual) return false;
    dispatch?.(state.tr.setSelection(NodeSelection.create(state.doc, side < 0 ? $edge.pos - beside.nodeSize : $edge.pos)).scrollIntoView());
    return true;
  }
  return false;
};

/** El resto de teclas (mover, borrar, Intro normal) las pone `baseKeymap` detrás de estas. */
export function kbKeys(openLink: () => void): Record<string, Command> {
  const link: Command = (state) => {
    if (state.selection.$from.parent.type === N.code_block) return false;
    openLink();
    return true;
  };
  return {
    "Mod-z": undo,
    "Mod-y": redo,
    "Shift-Mod-z": redo,
    "Mod-b": toggleMark(M.strong),
    "Mod-i": toggleMark(M.em),
    "Mod-e": toggleMark(M.code),
    "Mod-Shift-x": toggleMark(M.strike),
    "Mod-k": link,
    "Mod-Alt-0": setBlock("text"),
    "Mod-Alt-1": setBlock("h1"),
    "Mod-Alt-2": setBlock("h2"),
    "Mod-Alt-3": setBlock("h3"),
    "Mod-Shift-7": toggleList("ordered"),
    "Mod-Shift-8": toggleList("bullet"),
    "Mod-Shift-9": toggleList("task"),
    Enter: chainCommands(enterInTable, newlineInCode, splitItem, createParagraphNear, liftEmptyBlock, splitBlock),
    "Mod-Enter": chainCommands(exitCode, enterInTable),
    "Shift-Enter": hardBreak,
    Backspace: chainCommands(undoInputRule, cellEdge("start"), plainAtStart, liftAtStart, selectRawBeside(-1), (state, dispatch, view) => (state.selection.$from.parent.type === N.paragraph ? joinTextblockBackward(state, dispatch, view) : false)),
    Delete: chainCommands(cellEdge("end"), selectRawBeside(1)),
    Tab: chainCommands(tabInTable, sinkListItem(N.list_item), indentCode),
    "Shift-Tab": chainCommands(goToNextCell(-1), liftListItem(N.list_item)),
  };
}
