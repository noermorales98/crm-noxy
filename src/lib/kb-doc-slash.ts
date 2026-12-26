import { Plugin, PluginKey, type Command, type EditorState, type Transaction } from "prosemirror-state";
import { insertCallout, insertCodeBlock, insertRule, insertTable, setBlock, toggleList, toggleQuote } from "./kb-doc-commands.ts";

/** Menú que se abre al escribir «/»: qué ofrece y dónde está. La pantalla solo lo pinta. */
export type KbInsertKey = "text" | "h1" | "h2" | "h3" | "bullet" | "ordered" | "task" | "table" | "image" | "chart" | "callout" | "diagram" | "quote" | "code" | "rule" | "icon";
export type KbInsertItem = {
  key: KbInsertKey;
  label: string;
  words: string;
  /** Sin orden propia: la pantalla abre una ventana (la imagen, el icono, el gráfico o el diagrama). */
  command?: Command;
};

export const KB_INSERTS: KbInsertItem[] = [
  { key: "text", label: "Texto", words: "parrafo normal", command: setBlock("text") },
  { key: "h1", label: "Título 1", words: "titulo encabezado grande", command: setBlock("h1") },
  { key: "h2", label: "Título 2", words: "titulo encabezado mediano", command: setBlock("h2") },
  { key: "h3", label: "Título 3", words: "titulo encabezado pequeño", command: setBlock("h3") },
  { key: "bullet", label: "Lista", words: "puntos viñetas", command: toggleList("bullet") },
  { key: "ordered", label: "Lista numerada", words: "numeros pasos", command: toggleList("ordered") },
  { key: "task", label: "Lista de tareas", words: "pendientes casillas checklist", command: toggleList("task") },
  { key: "table", label: "Tabla", words: "filas columnas", command: insertTable },
  { key: "image", label: "Imagen", words: "foto captura" },
  { key: "chart", label: "Gráfico", words: "barras lineas dona datos" },
  { key: "callout", label: "Recuadro destacado", words: "nota aviso acuerdo importante", command: insertCallout },
  { key: "diagram", label: "Diagrama", words: "pasos flechas flujo proceso" },
  { key: "quote", label: "Cita", words: "frase", command: toggleQuote },
  { key: "code", label: "Código", words: "programa bloque", command: insertCodeBlock },
  { key: "rule", label: "Línea divisoria", words: "separador raya", command: insertRule },
  { key: "icon", label: "Icono", words: "simbolo dibujo" },
];

const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Lo que casa con lo escrito y se puede poner donde está el cursor. */
export function matchingInserts(state: EditorState, query: string): KbInsertItem[] {
  const wanted = plain(query.trim());
  return KB_INSERTS.filter((item) => {
    if (item.command ? !item.command(state) : (item.key === "chart" || item.key === "diagram") && !insertRule(state)) return false;
    return !wanted || plain(`${item.label} ${item.words}`).split(" ").some((word) => word.startsWith(wanted)) || plain(item.label).startsWith(wanted);
  });
}

export type KbSlash = { from: number; to: number; query: string; index: number };
type Meta = { close: true } | { index: number };
export const kbSlashKey = new PluginKey<KbSlash | null>("kb-slash");

/** Lo escrito tras la barra, si el cursor sigue ahí. */
function follow(state: EditorState, from: number, index: number): KbSlash | null {
  const { $from, empty } = state.selection;
  if (!empty || from < $from.start() || from >= $from.pos) return null;
  const typed = state.doc.textBetween(from, $from.pos, "\n", "\n");
  const query = /^\/([\p{L}\p{N}][\p{L}\p{N} ]{0,24})?$/u.exec(typed);
  return query ? { from, to: $from.pos, query: query[1] ?? "", index } : null;
}

/**
 * La barra se acaba de escribir al empezar una línea o tras un espacio. Se mira el cambio y no la tecla: los teclados de
 * teléfono y el dictado no avisan letra a letra.
 */
function justTyped(tr: Transaction, state: EditorState): boolean {
  if (!tr.docChanged || tr.getMeta("paste") || tr.getMeta("history$") || tr.getMeta("kb-external")) return false;
  const { $from, empty } = state.selection;
  if (!empty || $from.parent.type.name !== "paragraph" || !/(?:^|\s)\/$/.test($from.parent.textBetween(0, $from.parentOffset, "\n", "\n"))) return false;
  let added = false;
  tr.mapping.maps.at(-1)?.forEach((oldStart, oldEnd, start, end) => {
    added ||= end - start > oldEnd - oldStart && start < $from.pos && $from.pos <= end;
  });
  return added;
}

export function kbSlashPlugin(options: { choose: (item: KbInsertItem) => void; listId: string }) {
  return new Plugin<KbSlash | null>({
    key: kbSlashKey,
    state: {
      init: () => null,
      apply(tr, value, _before, state) {
        const meta = tr.getMeta(kbSlashKey) as Meta | undefined;
        if (meta && "close" in meta) return null;
        if (!value) return justTyped(tr, state) ? follow(state, state.selection.from - 1, 0) : null;
        if (meta && "index" in meta) return { ...value, index: meta.index };
        if (!tr.docChanged && !tr.selectionSet) return value;
        const next = follow(state, tr.mapping.map(value.from, -1), 0);
        // Tres letras sin ninguna coincidencia: era una barra normal.
        return next && next.query.length > 2 && matchingInserts(state, next.query).length === 0 ? null : next;
      },
    },
    props: {
      attributes: (state): Record<string, string> => {
        const slash = kbSlashKey.getState(state);
        const items = slash ? matchingInserts(state, slash.query) : [];
        return items.length ? { "aria-controls": options.listId, "aria-activedescendant": `${options.listId}-${items[Math.min(slash!.index, items.length - 1)].key}` } : {};
      },
      handleDOMEvents: {
        blur(view) {
          if (kbSlashKey.getState(view.state)) view.dispatch(view.state.tr.setMeta(kbSlashKey, { close: true } satisfies Meta));
          return false;
        },
      },
      handleKeyDown(view, event) {
        const slash = kbSlashKey.getState(view.state);
        if (!slash) return false;
        const items = matchingInserts(view.state, slash.query);
        const move = (index: number) => {
          view.dispatch(view.state.tr.setMeta(kbSlashKey, { index: (index + items.length) % items.length } satisfies Meta));
          return true;
        };
        const index = Math.min(slash.index, items.length - 1);
        if (event.key === "Escape") {
          view.dispatch(view.state.tr.setMeta(kbSlashKey, { close: true } satisfies Meta));
          return true;
        }
        if (items.length === 0) return false;
        if (event.key === "ArrowDown") return move(index + 1);
        if (event.key === "ArrowUp") return move(index - 1);
        if ((event.key === "Enter" || event.key === "Tab") && !event.shiftKey) {
          options.choose(items[index]);
          return true;
        }
        return false;
      },
    },
  });
}
