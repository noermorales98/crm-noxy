import { baseKeymap } from "prosemirror-commands";
import { dropCursor } from "prosemirror-dropcursor";
import { gapCursor } from "prosemirror-gapcursor";
import { history } from "prosemirror-history";
import { keymap } from "prosemirror-keymap";
import type { Fragment, Node as PMNode } from "prosemirror-model";
import { EditorState, NodeSelection, Plugin, PluginKey, Selection, TextSelection, type Command, type Transaction } from "prosemirror-state";
import { isInTable, tableEditing } from "prosemirror-tables";
import { Decoration, DecorationSet, EditorView, type NodeViewConstructor } from "prosemirror-view";
import { activeFormats, kbInputRules, kbKeys, kbShapePlugin, putVisual, setLink, withLastLine, type KbActive } from "./kb-doc-commands.ts";
import { kbBlocksText, readKbDoc, writeKbDoc, type KbSource } from "./kb-doc-markdown.ts";
import { cleanPastedHtml, flatSlice, pastedTextSlice } from "./kb-doc-paste.ts";
import { isSafeKbUrl, kbSchema, normalizeKbUrl } from "./kb-doc-schema.ts";
import type { KbVisual } from "./kb-visual.ts";
import { KB_INSERTS, kbSlashKey, kbSlashPlugin, matchingInserts, type KbInsertItem, type KbInsertKey } from "./kb-doc-slash.ts";
import { KB_IMAGE_MAX_BYTES, KB_IMAGE_PROBLEMS, kbImageId } from "./kb-image.ts";

export type KbSheetDialog = "link" | "image" | "icon" | "chart" | "diagram";
type Uploaded = { ok: true; src: string } | { ok: false; error: string };

export type KbSheetOptions = {
  label: string;
  describedBy?: string;
  listId: string;
  onChange: (markdown: string) => void;
  /** El primer título de un documento pegado en una página vacía. Sin esto, se queda en el texto. */
  onTitle?: (title: string) => void;
  notify: (message: string) => void;
  /** Sin subida (quien edita por un enlace), las imágenes solo se ponen por dirección. */
  images?: { upload: (file: Blob) => Promise<Uploaded>; copyHere: (id: string) => Promise<Uploaded> };
  nodeViews: Record<string, NodeViewConstructor>;
};
export type KbSheetSnapshot = { active: KbActive; canUndo: boolean; canRedo: boolean; slash: { items: KbInsertItem[]; index: number; from: number } | null; dialog: KbSheetDialog | null };

const { nodes: N } = kbSchema;
const uploadsKey = new PluginKey<DecorationSet>("kb-uploads");
type UploadMeta = { add: { id: object; pos: number; dom: HTMLElement } } | { remove: object };

/** Lo que se está subiendo se ve en su sitio, pero no es parte del texto: no se guarda. */
const uploadsPlugin = () =>
  new Plugin<DecorationSet>({
    key: uploadsKey,
    state: {
      init: () => DecorationSet.empty,
      apply(tr, set) {
        const next = set.map(tr.mapping, tr.doc);
        const meta = tr.getMeta(uploadsKey) as UploadMeta | undefined;
        if (!meta) return next;
        if ("add" in meta) return next.add(tr.doc, [Decoration.widget(meta.add.pos, meta.add.dom, { id: meta.add.id, key: "", side: 1, ignoreSelection: true, stopEvent: () => true })]);
        return next.remove(next.find(undefined, undefined, (spec) => spec.id === meta.remove));
      },
    },
    props: { decorations: (state) => uploadsKey.getState(state) },
  });

const isEmptyLine = (node: PMNode | null | undefined) => node?.type === N.paragraph && node.content.size === 0;
export const isBlankDoc = (doc: PMNode) => doc.children.every(isEmptyLine);

const placeholderPlugin = () =>
  new Plugin({
    props: {
      decorations(state) {
        const { $from, empty } = state.selection;
        const blank = isBlankDoc(state.doc);
        if (!blank && !(empty && $from.depth === 1 && isEmptyLine($from.parent))) return null;
        const pos = blank ? 0 : $from.before(1);
        const text = blank ? "Escribe aquí, o pulsa / para insertar" : "Pulsa / para insertar";
        return DecorationSet.create(state.doc, [Decoration.node(pos, pos + state.doc.nodeAt(pos)!.nodeSize, { class: blank ? "kb-empty kb-empty--doc" : "kb-empty", "data-placeholder": text })]);
      },
    },
  });

/** Cambia solo los bloques distintos: el cursor, el historial y lo que se está leyendo se quedan en su sitio. */
export function replaceChangedBlocks(state: EditorState, next: PMNode): Transaction | null {
  const before = state.doc.children;
  const after = next.children;
  let head = 0;
  while (head < before.length && head < after.length && before[head].eq(after[head])) head++;
  let tail = 0;
  while (tail < before.length - head && tail < after.length - head && before[before.length - 1 - tail].eq(after[after.length - 1 - tail])) tail++;
  if (head + tail === before.length && before.length === after.length) return null;
  const size = (list: readonly PMNode[]) => list.reduce((sum, node) => sum + node.nodeSize, 0);
  return state.tr.replaceWith(size(before.slice(0, head)), state.doc.content.size - size(before.slice(before.length - tail)), after.slice(head, after.length - tail));
}

const EMPTY: KbSheetSnapshot = {
  active: { strong: false, em: false, strike: false, code: false, link: null, block: "text", list: null, quote: false, callout: null, inTable: false, visual: null, image: null },
  canUndo: false,
  canRedo: false,
  slash: null,
  dialog: null,
};

/** La hoja donde se escribe: une el editor con el Markdown que se guarda. La pantalla la escucha con `subscribe`. */
function imageIds(content: PMNode | Fragment): Set<string> {
  const ids = new Set<string>();
  content.descendants((node) => {
    const id = node.type === N.image ? kbImageId(node.attrs.src) : null;
    if (id) ids.add(id);
  });
  return ids;
}

export class KbSheetController {
  view: EditorView | null = null;
  private options!: KbSheetOptions;
  private source: KbSource = readKbDoc("").source;
  private older: KbSource[] = [];
  private pending: string[] = [];
  private value = "";
  private listeners = new Set<() => void>();
  private snapshot = EMPTY;
  private dialog: KbSheetDialog | null = null;
  /** Dónde está ahora el dibujo de la ventana abierta: el documento puede cambiar mientras tanto. `null` = es nuevo. */
  private target: number | null = null;
  private targetNode: PMNode | null = null;
  /** Tras Escape, Tab sale del texto en vez de mover la lista o la celda. */
  private leaving = false;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  getSnapshot = () => this.snapshot;

  setOptions(options: KbSheetOptions) {
    this.options = options;
  }

  mount(place: HTMLElement, value: string) {
    const { doc, source } = readKbDoc(value);
    this.source = source;
    this.older = [];
    this.pending = [];
    this.value = value;
    const { listId } = this.options;
    let state = EditorState.create({
      doc,
      plugins: [
        kbSlashPlugin({ listId, choose: (item) => this.chooseSlash(item) }),
        kbInputRules(),
        keymap(kbKeys(() => this.open("link"))),
        keymap(baseKeymap),
        tableEditing(),
        history(),
        dropCursor({ width: 2, class: "kb-drop" }),
        gapCursor(),
        kbShapePlugin(),
        uploadsPlugin(),
        placeholderPlugin(),
        // Fuera de listas y tablas, Tab no hace nada: saltar a otro botón a mitad de una frase desconcierta.
        new Plugin({ props: { handleKeyDown: (_view, event) => event.key === "Tab" } }),
      ],
    });
    const last = withLastLine(state);
    if (last) state = state.apply(last.setMeta("addToHistory", false));
    this.view = new EditorView(place, {
      state,
      attributes: { role: "textbox", "aria-multiline": "true", "aria-label": this.options.label, "data-kb-body": "", spellcheck: "true", ...(this.options.describedBy ? { "aria-describedby": this.options.describedBy } : {}) },
      nodeViews: this.options.nodeViews,
      dispatchTransaction: (tr) => this.apply(tr),
      transformPastedHTML: (html) => {
        const clean = cleanPastedHtml(html);
        if (clean.droppedImages) this.options.notify(clean.droppedImages === 1 ? "Una imagen no se pudo pegar. Guárdala y arrástrala aquí" : `${clean.droppedImages} imágenes no se pudieron pegar. Guárdalas y arrástralas aquí`);
        return clean.html;
      },
      clipboardTextParser: (text, _context, plain) => pastedTextSlice(text, plain),
      handlePaste: (view, event, slice) => this.paste(view, event, slice),
      handleDrop: (view, event, _slice, moved) => {
        // Al mover una imagen de la hoja, el navegador añade también su archivo: no hay que subirla otra vez.
        if (moved || view.dragging) return false;
        const files = [...(event.dataTransfer?.files ?? [])];
        if (!files.length) return false;
        this.addFiles(files, view.posAtCoords({ left: event.clientX, top: event.clientY })?.pos);
        return true;
      },
      handleClick: (view, pos, event) => {
        if (!event.metaKey && !event.ctrlKey) return false;
        const href = view.state.doc.resolve(pos).marks().find((mark) => mark.type === kbSchema.marks.link)?.attrs.href as string | undefined;
        if (!href || !isSafeKbUrl(href)) return false;
        window.open(href, "_blank", "noopener,noreferrer");
        return true;
      },
      handleDoubleClickOn: (_view, _pos, node, nodePos) => {
        if (node.type !== N.visual) return false;
        this.editVisual(nodePos);
        return true;
      },
      handleKeyDown: (view, event) => {
        if (event.key === "Escape") this.leaving = !kbSlashKey.getState(view.state);
        else if (event.key !== "Shift" && event.key !== "Tab") this.leaving = false;
        if (event.key === "Enter" && !event.metaKey && !event.ctrlKey && this.snapshot.active.visual) {
          this.editVisual(view.state.selection.from);
          return true;
        }
        return false;
      },
      handleDOMEvents: {
        keydown: (_view, event) => event.key === "Tab" && this.leaving,
        focus: () => {
          this.leaving = false;
          return false;
        },
      },
    });
    this.publish();
  }

  destroy() {
    this.view?.destroy();
    this.view = null;
    this.dialog = null;
    this.publish();
  }

  /** El texto que manda la página. Si es lo que esta hoja acaba de escribir, no hay nada que hacer. */
  setValue(value: string) {
    if (value === this.value) return;
    this.value = value;
    const echo = this.pending.indexOf(value);
    if (echo >= 0) {
      this.pending = this.pending.slice(echo + 1);
      return;
    }
    this.pending = [];
    if (!this.view) return;
    const { doc, source } = readKbDoc(value);
    this.older = [this.source, ...this.older].slice(0, 5);
    this.source = source;
    const tr = replaceChangedBlocks(this.view.state, doc);
    if (tr) this.view.dispatch(tr.setMeta("kb-external", true));
  }

  private apply(tr: Transaction) {
    const { view } = this;
    if (!view) return;
    view.updateState(view.state.apply(tr));
    if (tr.docChanged && this.target !== null) {
      const { pos, deletedAfter } = tr.mapping.mapResult(this.target);
      this.target = deletedAfter ? this.sameVisual(tr) : pos;
    }
    if (tr.docChanged && !tr.getMeta("kb-external")) {
      const markdown = this.write(tr);
      if (markdown !== (this.pending.at(-1) ?? this.value)) {
        this.pending.push(markdown);
        this.options.onChange(markdown);
      }
    }
    this.publish();
  }

  /** Al llegar cambios de otra persona se reescriben los bloques: el dibujo sigue ahí si queda uno solo igual. */
  private sameVisual(tr: Transaction): number | null {
    const places = (doc: PMNode) => {
      const found: number[] = [];
      doc.descendants((node, pos) => void (this.targetNode && node.eq(this.targetNode) && found.push(pos)));
      return found;
    };
    const now = places(tr.doc);
    // Si antes había dos iguales, el que queda puede ser el otro.
    return now.length === 1 && places(tr.before).length === 1 ? now[0] : null;
  }

  private write(tr: Transaction): string {
    const { doc } = this.view!.state;
    // Al deshacer un cambio que vino de fuera se vuelve al texto de antes, con sus caracteres.
    if (tr.getMeta("history$")) {
      const source = this.older.find((one) => writeKbDoc(doc, one) === one.text);
      if (source) {
        this.older = [this.source, ...this.older.filter((one) => one !== source)];
        this.source = source;
        return source.text;
      }
    }
    return writeKbDoc(doc, this.source);
  }

  private publish() {
    const state = this.view?.state;
    if (!state) this.snapshot = EMPTY;
    else {
      const slash = kbSlashKey.getState(state);
      const items = slash ? matchingInserts(state, slash.query) : [];
      const keys = kbKeys(() => {});
      this.snapshot = {
        active: activeFormats(state),
        canUndo: keys["Mod-z"](state),
        canRedo: keys["Mod-y"](state),
        slash: slash && items.length ? { items, index: Math.min(slash.index, items.length - 1), from: slash.from } : null,
        dialog: this.dialog,
      };
    }
    this.listeners.forEach((listener) => listener());
  }

  run(command: Command): boolean {
    const { view } = this;
    if (!view) return false;
    const done = command(view.state, view.dispatch, view);
    view.focus();
    return done;
  }
  can(command: Command): boolean {
    return this.view ? command(this.view.state) : false;
  }
  focus(at: "start" | "keep" = "keep") {
    const { view } = this;
    if (!view) return;
    if (at === "start") view.dispatch(view.state.tr.setSelection(Selection.atStart(view.state.doc)));
    view.focus();
  }

  /** Elige el gráfico o diagrama que hay ahí y abre su ventana. */
  editVisual(pos: number) {
    const { view } = this;
    if (view?.state.doc.nodeAt(pos)?.type !== N.visual) return;
    view.dispatch(view.state.tr.setSelection(NodeSelection.create(view.state.doc, pos)));
    this.open(this.snapshot.active.visual!.visual.kind);
  }
  open(dialog: KbSheetDialog) {
    const { visual } = this.snapshot.active;
    this.target = visual?.visual.kind === dialog ? visual.pos : null;
    this.targetNode = this.target === null ? null : this.view!.state.doc.nodeAt(this.target);
    this.dialog = dialog;
    this.publish();
  }
  closeDialog = () => {
    this.dialog = null;
    this.publish();
  };

  /** Deja puesto lo que hay en la ventana. Si el dibujo que se cambiaba ya no está, se pone de nuevo donde está el cursor. */
  saveVisual(visual: KbVisual) {
    const command = putVisual(visual, this.target);
    if (!this.can(command)) return this.options.notify("Aquí no cabe. Cierra la ventana y pon el cursor en otro párrafo");
    this.closeDialog();
    this.run(command);
  }

  insert(key: KbInsertKey) {
    const item = KB_INSERTS.find((one) => one.key === key)!;
    if (item.command) this.run(item.command);
    else this.open(key as KbSheetDialog);
  }
  chooseSlash(item: KbInsertItem) {
    const { view } = this;
    const slash = view && kbSlashKey.getState(view.state);
    if (!view || !slash) return;
    view.dispatch(view.state.tr.delete(slash.from, slash.to).setMeta(kbSlashKey, { close: true }));
    this.insert(item.key);
  }

  /** Lo elegido, en bloques enteros y con su sitio en el Markdown. */
  readSelection(): { start: number; end: number; text: string } {
    const { view } = this;
    if (!view) return { start: 0, end: 0, text: "" };
    const { doc, selection } = view.state;
    if (selection.empty) return kbBlocksText(doc, this.source, 0, 0);
    const { $from, $to } = selection;
    const last = $to.index(0) + ($to.depth > 0 && ($to.parentOffset > 0 || $to.index(0) === $from.index(0)) ? 1 : 0);
    return kbBlocksText(doc, this.source, $from.index(0), Math.max(last, $from.index(0) + 1));
  }

  // ─── Pegar e imágenes ───────────────────────────────────────────────────────

  private paste(view: EditorView, event: ClipboardEvent, slice: Parameters<NonNullable<EditorView["props"]["handlePaste"]>>[2]): boolean {
    const { state } = view;
    if (state.selection.$from.parent.type === N.code_block) return false;
    const files = [...(event.clipboardData?.files ?? [])];
    const html = event.clipboardData?.getData("text/html") ?? "";
    const text = event.clipboardData?.getData("text/plain").trim() ?? "";
    // «Copiar imagen» manda el archivo y un HTML con solo esa imagen; Word y Excel mandan un dibujo del texto, que sobra.
    if (files.length && !text && !/data-pm-slice/.test(html)) {
      this.addFiles(files);
      return true;
    }
    if (/^(https?:\/\/|www\.)\S+$/i.test(text) && normalizeKbUrl(text) && state.selection instanceof TextSelection && !/<img/i.test(html)) return setLink(text, text)(state, view.dispatch);

    // Solo se copian las que trae lo pegado. Las que ya estaban en el documento no: quien edita por un enlace puede escribir
    // la dirección de una imagen que no le toca ver, y copiarla aquí se la abriría.
    const already = imageIds(state.doc);
    const pasted = [...imageIds(slice.content)].filter((id) => !already.has(id));

    let tr = state.tr;
    if (isInTable(state)) {
      let hasTable = false;
      slice.content.descendants((node) => void (hasTable ||= Boolean(node.type.spec.tableRole)));
      if (hasTable || !(state.selection instanceof TextSelection)) {
        queueMicrotask(() => this.adoptImages(pasted));
        return false;
      }
      const flat = flatSlice(slice);
      tr = tr.replaceWith(state.selection.from, state.selection.to, flat);
      tr.setSelection(TextSelection.create(tr.doc, state.selection.from + flat.size));
    } else {
      const first = slice.content.firstChild;
      const title = first?.type === N.heading && first.attrs.level === 1 && slice.content.childCount > 1 ? first.textContent.trim() : "";
      if (title && this.options.onTitle && isBlankDoc(state.doc)) {
        const rest = slice.content.cut(first!.nodeSize);
        tr = tr.replaceWith(0, state.doc.content.size, rest);
        tr.setSelection(Selection.atEnd(tr.doc));
        this.options.onTitle(title);
      } else tr = tr.replaceSelection(slice);
    }
    view.dispatch(tr.scrollIntoView().setMeta("paste", true).setMeta("uiEvent", "paste"));
    this.adoptImages(pasted);
    return true;
  }

  /** Una imagen pegada desde otra página se copia a esta. Si es de aquí, el servidor devuelve la misma. */
  private copies = new Map<string, Promise<Uploaded>>();
  private adoptImages(ids: string[]) {
    const { view, options: { images } } = this;
    if (!images || !view) return;
    for (const id of ids) {
      // Pegada dos veces, se copia una sola.
      const copying = this.copies.get(id) ?? images.copyHere(id);
      this.copies.set(id, copying);
      void copying.then((copy) => {
        if (!copy.ok) {
          this.copies.delete(id);
          return this.options.notify("Una imagen pegada no se pudo copiar a este documento. Vuelve a subirla");
        }
        if (kbImageId(copy.src) === id) return;
        if (this.view !== view) return this.options.notify("Saliste del texto antes de copiar una imagen pegada. Quítala y vuelve a pegarla");
        const tr = view.state.tr;
        view.state.doc.descendants((node, pos) => {
          if (node.type === N.image && kbImageId(node.attrs.src) === id) tr.setNodeAttribute(pos, "src", copy.src);
        });
        if (tr.docChanged) view.dispatch(tr.setMeta("addToHistory", false));
      });
    }
  }

  addFiles(files: File[], at?: number) {
    const { view, options } = this;
    if (!view) return;
    if (!options.images) return options.notify("Desde este enlace no se pueden subir imágenes");
    const pos = at ?? view.state.selection.to;
    for (const file of files) {
      if (!/^image\/(png|jpeg|webp|gif)$/.test(file.type)) options.notify(KB_IMAGE_PROBLEMS.type);
      else if (file.size > KB_IMAGE_MAX_BYTES) options.notify(KB_IMAGE_PROBLEMS.big);
      else if (file.size === 0) options.notify(KB_IMAGE_PROBLEMS.empty);
      else this.upload(file, pos);
    }
  }

  private upload(file: File, pos: number) {
    const view = this.view!;
    const id = {};
    const dom = document.createElement("span");
    dom.className = "kb-upload";
    dom.contentEditable = "false";
    const say = (text: string, ...buttons: [string, () => void][]) => {
      dom.replaceChildren(
        Object.assign(document.createElement("span"), { textContent: text }),
        ...buttons.map(([label, onclick]) => Object.assign(document.createElement("button"), { type: "button", textContent: label, onclick })),
      );
    };
    dom.setAttribute("role", "status");
    const drop = () => this.view === view && view.dispatch(view.state.tr.setMeta(uploadsKey, { remove: id } satisfies UploadMeta));
    const send = async () => {
      say(`Subiendo «${file.name}»…`);
      const result = await this.options.images!.upload(file);
      if (this.view !== view) return this.options.notify(`Saliste del texto antes de que subiera «${file.name}». Vuelve a ponerla`);
      if (!result.ok) return say(`${result.error}.`, ["Reintentar", () => void send()], ["Quitar", drop]);
      const spot = uploadsKey.getState(view.state)!.find(undefined, undefined, (spec) => spec.id === id)[0];
      // El sitio donde iba se borró mientras subía: ya no la quieren ahí.
      if (!spot) return;
      const image = N.image.create({ src: result.src, alt: "" });
      const tr = view.state.tr.setMeta(uploadsKey, { remove: id } satisfies UploadMeta);
      const $at = tr.doc.resolve(spot.from);
      const inline = $at.parent.isTextblock && $at.parent.canReplaceWith($at.index(), $at.index(), N.image);
      if (inline) tr.insert(spot.from, image);
      else tr.insert($at.depth ? $at.after(1) : spot.from, N.paragraph.create(null, image));
      view.dispatch(tr);
    };
    view.dispatch(view.state.tr.setMeta(uploadsKey, { add: { id, pos, dom } } satisfies UploadMeta));
    void send();
  }
}
