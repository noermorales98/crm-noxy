import type { TodayRow } from "./today.ts";

export type UndoInfo = { previousFollowUpAt?: string | null; activityId?: string };
export type LastDone = { seq: number; key: string; message: string; undo: UndoInfo; busy: boolean };
export type ActionsState = {
  original: TodayRow[];
  hidden: string[];
  pending: string[];
  last: LastDone | null;
  seq: number;
  notice: string | null;
  /** Cambia con cada aviso, aunque el texto se repita, para que el lector de pantalla lo reanuncie. */
  noticeSeq: number;
};
export type ActionsEvent =
  | { type: "markStart"; key: string }
  | { type: "markOk"; key: string; message: string; undo: UndoInfo }
  | { type: "markFail"; key: string }
  | { type: "undoStart"; key: string }
  | { type: "undoOk"; key: string }
  | { type: "undoFail"; key: string }
  | { type: "expire"; seq: number }
  | { type: "reset"; rows: TodayRow[] };

export const NOT_SAVED = "No se guardó";

export function initialState(rows: TodayRow[]): ActionsState {
  return { original: rows, hidden: [], pending: [], last: null, seq: 0, notice: null, noticeSeq: 0 };
}

/** Filas visibles: el orden original menos las ocultas (así deshacer devuelve la fila a su sitio). */
export function visibleRows(state: ActionsState): TodayRow[] {
  return state.original.filter((row) => !state.hidden.includes(row.key));
}

export function reduce(state: ActionsState, event: ActionsEvent): ActionsState {
  const say = (notice: string) => ({ notice, noticeSeq: state.noticeSeq + 1 });
  switch (event.type) {
    case "markStart": {
      if (state.pending.includes(event.key) || state.hidden.includes(event.key)) return state;
      if (!state.original.some((r) => r.key === event.key)) return state;
      return { ...state, hidden: [...state.hidden, event.key], pending: [...state.pending, event.key] };
    }
    case "markOk": {
      if (!state.pending.includes(event.key)) return state;
      const base = { ...state, pending: state.pending.filter((k) => k !== event.key), ...say(event.message) };
      // Si hay un deshacer en vuelo no se pisa: esa acción queda hecha pero sin «Deshacer» (decisión: mantener la
      // respuesta del deshacer atada a su clave es más seguro que encolar un segundo deshacer).
      if (state.last?.busy) return base;
      const seq = state.seq + 1;
      return { ...base, seq, last: { seq, key: event.key, message: event.message, undo: event.undo, busy: false } };
    }
    case "markFail": {
      if (!state.pending.includes(event.key)) return state;
      return {
        ...state,
        hidden: state.hidden.filter((k) => k !== event.key),
        pending: state.pending.filter((k) => k !== event.key),
        ...say(NOT_SAVED),
      };
    }
    case "undoStart":
      if (!state.last || state.last.key !== event.key || state.last.busy) return state;
      return { ...state, last: { ...state.last, busy: true } };
    case "undoOk":
      if (!state.last || state.last.key !== event.key || !state.last.busy) return state;
      return { ...state, hidden: state.hidden.filter((k) => k !== event.key), last: null, ...say("Deshecho") };
    case "undoFail":
      if (!state.last || state.last.key !== event.key || !state.last.busy) return state;
      return { ...state, last: { ...state.last, busy: false }, ...say(NOT_SAVED) };
    case "expire":
      if (!state.last || state.last.seq !== event.seq || state.last.busy) return state;
      return { ...state, last: null };
    case "reset":
      return initialState(event.rows);
  }
}
