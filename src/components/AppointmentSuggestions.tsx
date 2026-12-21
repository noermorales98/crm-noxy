"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon, Calendar03Icon, CheckmarkCircle01Icon } from "@hugeicons/core-free-icons";
import { buttonClass } from "@/src/components/ui";
import { StepRowsSkeleton } from "@/src/components/appointments/AppointmentDetailSkeleton";
import { useToast } from "@/src/context/ToastContext";
import { onAppointmentAction, reportAppointmentBusy } from "@/src/lib/appointment-actions";
import { modelFromTarget, readSuggestionModel, storeSuggestionModel } from "@/src/lib/suggestion-model";
import { formatDueDate, groupByKind, localToday, resultHref } from "@/src/lib/appointment-detail";

export type Suggestion = {
  id: string;
  type: "TASK" | "APPOINTMENT" | "CONTACT" | "SUGGESTION";
  title: string;
  detail: string | null;
  payload: Record<string, unknown>;
  status: "PENDING" | "ACCEPTED" | "DISMISSED";
  resultType?: string | null;
  resultId?: string | null;
};

const TYPE_LABEL: Record<Suggestion["type"], string> = { TASK: "Tarea", APPOINTMENT: "Cita de seguimiento", CONTACT: "Contacto nuevo", SUGGESTION: "Recomendación" };
const GROUP_LABEL: Record<"TASK" | "CONTACT" | "SUGGESTION", string> = { TASK: "Tareas", CONTACT: "Contactos nuevos", SUGGESTION: "Recomendaciones" };
// Una recomendación no crea nada en el CRM: aceptarla solo la da por leída.
const ADD_LABEL: Record<Suggestion["type"], string> = { TASK: "Agregar", APPOINTMENT: "Agendar", CONTACT: "Crear", SUGGESTION: "Entendido" };
const RESULT_LABEL: Record<string, string> = { Task: "Abrir la tarea", Appointment: "Abrir la cita", Contact: "Abrir el contacto" };

// Gramática única de botón (DESIGN.md › Buttons), a 32 px en escritorio: «Agregar», «Agendar», «Crear», «Entendido» y
// «Reintentar» con contorno; «Descartar» discreto; «Agregar las N tareas» y «Recuperar» como enlace.
const addBtn = buttonClass({ variant: "outline", size: "xs" });
const quietBtn = buttonClass({ variant: "ghost", size: "xs" });
const linkBtn = buttonClass({ variant: "link", size: "xs", className: "-mr-2.5" });
// «Quitar» borra la tarea creada: texto en rojo, para que no pese lo mismo que «Recuperar».
const dangerLinkBtn =
  "crm-press -mr-2.5 inline-flex min-h-11 shrink-0 items-center rounded-control px-2.5 text-xs font-medium text-danger transition-colors hover:bg-danger-soft disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-8";

const text = (value: unknown) => (typeof value === "string" && value ? value : null);

/** Fecha de la sugerencia, legible, y si ya pasó. */
function when(s: Suggestion, today: string): { line: string; overdue: boolean } | null {
  const p = s.payload;
  if (s.type === "TASK") {
    const due = text(p.dueDate) ? formatDueDate(text(p.dueDate)!, today) : null;
    return due ? { line: due.overdue ? `Vencía el ${due.label}` : due.label, overdue: due.overdue } : null;
  }
  if (s.type === "APPOINTMENT") {
    const date = text(p.date) ? formatDueDate(text(p.date)!, today) : null;
    const parts = [date?.label ?? text(p.date), text(p.time), `${typeof p.durationMinutes === "number" ? p.durationMinutes : 30} min`].filter(Boolean);
    return { line: parts.join(" · "), overdue: Boolean(date?.overdue) };
  }
  if (s.type === "CONTACT") {
    const line = [text(p.email), text(p.phone), text(p.company)].filter(Boolean).join(" · ");
    return line ? { line, overdue: false } : null;
  }
  return null;
}

/**
 * Sugerencias de la IA de una cita: carga, generación (también cuando llega una nota nueva), decisión una por una y en
 * bloque. La comparten la fase «Después» y la tarjeta «Próxima sesión». `appointmentId` nulo = aún no hay cita.
 */
export function useAppointmentSuggestions(appointmentId: string | null) {
  const { addToast } = useToast();
  const [items, setItems] = useState<Suggestion[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  // Fallo de la IA que se resuelve cambiando de modelo: se muestra con el motivo y un botón para reintentar.
  const [failure, setFailure] = useState<string | null>(null);
  // Tras cambiar las notas la IA genera sola: se consulta cada pocos segundos (máx. 1 minuto) hasta que lleguen.
  const [watching, setWatching] = useState(false);
  const baseline = useRef(0);
  const inFlight = useRef(false); // un doble clic rápido no envía dos veces
  const loadSeq = useRef(0); // una carga vieja no pisa a una más reciente

  const load = useCallback(async () => {
    if (!appointmentId) return;
    const seq = ++loadSeq.current;
    try {
      const res = await fetch(`/api/appointments/${appointmentId}/suggestions`);
      if (!res.ok) throw new Error();
      const data = (await res.json()) as Suggestion[];
      if (seq !== loadSeq.current) return;
      setItems(data);
      setLoadError(false);
    } catch {
      if (seq !== loadSeq.current) return;
      setLoadError(true);
      setItems((current) => current ?? []);
    }
  }, [appointmentId]);

  // Otra cita empieza limpia: sin pasos, ni fallo de la IA, ni espera de la anterior.
  useEffect(() => {
    setItems(null);
    setFailure(null);
    setWatching(false);
    void load();
  }, [load]);

  useEffect(() => {
    const onNotesChanged = () => {
      baseline.current = items?.length ?? 0;
      setWatching(true);
    };
    window.addEventListener("meeting-notes-changed", onNotesChanged);
    return () => window.removeEventListener("meeting-notes-changed", onNotesChanged);
  }, [items]);

  useEffect(() => {
    if (!watching) return;
    let ticks = 0;
    const timer = setInterval(() => {
      ticks += 1;
      void load();
      if (ticks >= 10) setWatching(false);
    }, 6000);
    return () => clearInterval(timer);
  }, [watching, load]);

  useEffect(() => {
    if (watching && items && items.length > baseline.current) {
      addToast(`La IA agregó ${items.length - baseline.current} pasos nuevos.`, "success");
      setWatching(false);
    }
  }, [items, watching, addToast]);

  const generate = async (modelId: string = readSuggestionModel()) => {
    if (!appointmentId || inFlight.current) return;
    inFlight.current = true;
    setBusy("generate");
    setFailure(null);
    storeSuggestionModel(modelId);
    try {
      const res = await fetch(`/api/appointments/${appointmentId}/suggestions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(modelId ? { modelId } : {}),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; created?: number; total?: number; fellBack?: boolean };
      if (!res.ok) {
        const message = data.error ?? "No se pudieron sugerir pasos.";
        // Un fallo del proveedor o del modelo (502/503) se resuelve cambiando de modelo: queda a la vista con el motivo.
        if (res.status === 502 || res.status === 503) setFailure(message);
        else addToast(message, "error");
      } else {
        if (data.fellBack) addToast("El modelo elegido falló y se usó un modelo ligero de NVIDIA.", "info");
        addToast(data.created ? `${data.created} pasos nuevos.` : data.total ? "No hay pasos nuevos: la IA repitió los que ya tienes." : "La IA no encontró pasos en las notas.", "success");
      }
      await load();
    } catch {
      addToast("Error de red.", "error");
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  };

  /** Deshace un descarte: el paso vuelve a «por decidir». */
  const restore = async (s: Suggestion) => {
    if (inFlight.current) {
      addToast("Espera a que termine la acción en curso y vuelve a intentarlo.", "info");
      return;
    }
    inFlight.current = true;
    setBusy(`restore-${s.id}`);
    try {
      if (await send(s, "restore", true)) addToast("Paso recuperado.", "success");
      await load();
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  };
  const restoreRef = useRef(restore);
  restoreRef.current = restore;

  const decideRef = useRef<((s: Suggestion, action: "accept" | "dismiss", extra?: { dueToday?: boolean }) => Promise<void>) | null>(null);

  /** Deshace el alta de una o varias tareas: se borran y los pasos vuelven a «por decidir». */
  const unaccept = async (list: Suggestion[]) => {
    if (inFlight.current) {
      addToast("Espera a que termine la acción en curso y vuelve a intentarlo.", "info");
      return;
    }
    inFlight.current = true;
    setBusy("undo");
    let undone = 0;
    try {
      for (const s of list) {
        if (!(await send(s, "unaccept", true))) break;
        undone += 1;
      }
      if (undone === 1 && list.length === 1) addToast("Tarea quitada: el paso vuelve a estar por decidir.", "success", { label: "Deshacer", onClick: () => void decideRef.current?.(list[0], "accept", { dueToday: Boolean(when(list[0], localToday())?.overdue) }) });
      else if (undone > 0) addToast(`${undone} tareas quitadas: los pasos vuelven a estar por decidir.`, "success");
      await load();
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  };
  const unacceptRef = useRef(unaccept);
  unacceptRef.current = unaccept;

  /** Decide una sugerencia en el servidor. Devuelve si se aplicó; `quiet` calla el aviso (lo da quien decide en bloque). */
  const send = async (s: Suggestion, action: "accept" | "dismiss" | "restore" | "unaccept", quiet = false, extra: { dueToday?: boolean } = {}) => {
    try {
      const res = await fetch(`/api/appointments/${appointmentId}/suggestions/${s.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...extra }) });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) {
        addToast(data.error ?? "No se pudo completar la acción.", "error");
        return false;
      }
      // Un descarte se puede deshacer desde el aviso (o luego con «Recuperar» en las ya decididas).
      if (!quiet && action === "dismiss") addToast("Paso descartado.", "success", { label: "Deshacer", onClick: () => void restoreRef.current(s) });
      // Una tarea agregada también se deshace desde el aviso: se borra y el paso vuelve a «por decidir».
      else if (!quiet && action === "accept" && s.type === "TASK") addToast(data.message ?? "Tarea creada.", "success", { label: "Deshacer", onClick: () => void unacceptRef.current([s]) });
      else if (!quiet) addToast(data.message ?? "Paso agregado.", "success");
      return true;
    } catch {
      addToast("Error de red.", "error");
      return false;
    }
  };

  const decide = async (s: Suggestion, action: "accept" | "dismiss", extra: { dueToday?: boolean } = {}) => {
    if (inFlight.current) {
      addToast("Espera a que termine la acción en curso y vuelve a intentarlo.", "info");
      return;
    }
    inFlight.current = true;
    setBusy(`${action}-${s.id}`);
    try {
      await send(s, action, false, extra);
      await load();
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  };

  decideRef.current = decide;

  /** Agrega todas las tareas pendientes, una tras otra; se detiene en el primer error y avisa cuántas se crearon. */
  const acceptAllTasks = async () => {
    if (inFlight.current) return;
    const tasks = (items ?? []).filter((s) => s.status === "PENDING" && s.type === "TASK");
    if (tasks.length === 0) return;
    inFlight.current = true;
    setBusy("bulk");
    const created: Suggestion[] = [];
    try {
      const today = localToday();
      for (const task of tasks) {
        // Una tarea cuya fecha sugerida ya pasó se agrega para hoy: no nace vencida.
        if (!(await send(task, "accept", true, { dueToday: Boolean(when(task, today)?.overdue) }))) break;
        created.push(task);
      }
      // El alta en bloque se deshace entera desde el aviso.
      if (created.length > 0) {
        addToast(created.length === 1 ? "1 tarea creada." : `${created.length} tareas creadas.`, "success", { label: "Deshacer", onClick: () => void unacceptRef.current(created) });
      }
      await load();
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  };

  // La cabecera pide «Sugerir pasos» (con el modelo elegido); el estado vuelve a su botón.
  const generateRef = useRef(generate);
  generateRef.current = generate;
  useEffect(() => onAppointmentAction((action, target) => action === "generate" && void generateRef.current(modelFromTarget(target))), []);
  useEffect(() => reportAppointmentBusy("generate", busy === "generate"), [busy]);

  const pending = (items ?? []).filter((s) => s.status === "PENDING");
  return {
    items,
    pending,
    decided: (items ?? []).filter((s) => s.status !== "PENDING"),
    nextSessions: pending.filter((s) => s.type === "APPOINTMENT"),
    loadError,
    busy,
    failure,
    watching,
    load,
    generate,
    decide,
    restore,
    unaccept,
    acceptAllTasks,
  };
}

export type SuggestionsState = ReturnType<typeof useAppointmentSuggestions>;

/**
 * Un paso por decidir: el título y, debajo, la fecha con «Descartar» y «Agregar» en una línea. El detalle de la IA no
 * ocupa la fila: se abre al pulsar el título.
 */
function Row({ s, state, today }: { s: Suggestion; state: SuggestionsState; today: string }) {
  const info = when(s, today);
  const [open, setOpen] = useState(false);
  // Una cita sugerida con fecha pasada no se agenda: se descarta o se agenda a mano.
  const blocked = s.type === "APPOINTMENT" && Boolean(info?.overdue);
  // Una tarea con la fecha sugerida ya pasada se agrega para hoy, no vencida.
  const forToday = s.type === "TASK" && Boolean(info?.overdue);
  const accepting = state.busy === `accept-${s.id}`;
  const dismissing = state.busy === `dismiss-${s.id}`;
  const detailId = `step-detail-${s.id}`;
  return (
    <li className="border-t border-line px-4 py-2.5 first:border-t-0">
      {s.detail ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={open ? detailId : undefined}
          onClick={() => setOpen((v) => !v)}
          title={open ? "Ocultar el detalle" : "Ver el detalle de la IA"}
          className="block w-full rounded-control text-left text-sm font-medium leading-snug text-text-primary outline-none decoration-line underline-offset-[3px] hover:underline focus-visible:ring-2 focus-visible:ring-focus"
        >
          {s.title}
        </button>
      ) : (
        <p className="text-sm font-medium leading-snug text-text-primary">{s.title}</p>
      )}
      {open && s.detail && <p id={detailId} className="mt-1 text-xs leading-relaxed text-text-secondary">{s.detail}</p>}
      <div className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-1">
        {info ? (
          <span className={`inline-flex min-w-0 flex-1 items-center gap-1 text-xs tabular-nums ${info.overdue ? "font-medium text-danger" : "text-text-secondary"}`}>
            <HugeiconsIcon icon={info.overdue ? Alert02Icon : Calendar03Icon} size={12} aria-hidden="true" className="shrink-0" />
            <span className="truncate">{blocked ? `Ya pasó: ${info.line}. Descártala o agéndala a mano.` : info.line}</span>
          </span>
        ) : (
          <span className="flex-1 text-xs text-text-secondary">{s.type === "SUGGESTION" ? "Recomendación de la IA" : ""}</span>
        )}
        <button type="button" className={quietBtn} disabled={state.busy !== null} onClick={() => state.decide(s, "dismiss")} aria-busy={dismissing || undefined} aria-label={`Descartar: ${s.title}`}>
          {dismissing ? "Descartando…" : "Descartar"}
        </button>
        {!blocked && (
          <button
            type="button"
            className={addBtn}
            disabled={state.busy !== null}
            aria-busy={accepting || undefined}
            onClick={() => state.decide(s, "accept", { dueToday: forToday })}
            aria-label={`${forToday ? "Agregar hoy" : ADD_LABEL[s.type]}: ${s.title}`}
            title={forToday ? "La fecha sugerida ya pasó: se agrega con fecha de hoy." : undefined}
          >
            {accepting ? "Agregando…" : forToday ? "Agregar hoy" : ADD_LABEL[s.type]}
          </button>
        )}
      </div>
    </li>
  );
}

function Status({ children }: { children: string }) {
  return (
    <p role="status" className="flex items-center gap-2 border-b border-line px-4 py-3 text-sm font-medium text-text-secondary-strong">
      <span aria-hidden="true" className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />
      {children}
    </p>
  );
}

const GROUP_TITLE: Record<Suggestion["type"], string> = { ...GROUP_LABEL, APPOINTMENT: "Próxima sesión" };

/**
 * Columna «Siguientes pasos»: los pasos por decidir agrupados (tareas, próxima sesión, contactos, recomendaciones),
 * «Agregar las N tareas» junto al título de las tareas, «Sugerir pasos» con elección de modelo (`suggestMenu`) y, al pie,
 * las ya decididas. En escritorio ocupa el alto de la pantalla y su lista se desplaza dentro.
 */
export function NextSteps({ state, sourceLabel, hasNotes, upcoming, suggestMenu }: { state: SuggestionsState; sourceLabel: string | null; hasNotes: boolean; upcoming: boolean; suggestMenu: (compact: boolean) => ReactNode }) {
  const today = localToday();
  const tasks = state.pending.filter((s) => s.type === "TASK");
  const groups = groupByKind(state.pending);
  const count = state.pending.length;

  return (
    <section aria-labelledby="next-steps-title" className="flex flex-col rounded-surface border border-line bg-surface-elevated lg:h-full">
      {/* Sin overflow-hidden en la tarjeta: el menú de «Sugerir pasos» puede salir de ella sin recortarse. */}
      <div className="relative flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <h2 id="next-steps-title" className="whitespace-nowrap text-base font-semibold text-text-primary">
            Siguientes pasos{count > 0 && <span className="font-normal text-text-secondary"> · {count}</span>}
          </h2>
          {/* De dónde salen los pasos, a la vista (también en táctil). */}
          {count > 0 && <p className="truncate text-xs text-text-secondary">{sourceLabel ? `De ${sourceLabel}` : "De las notas de la reunión"}</p>}
        </div>
        {/* «Sugerir pasos» vive en el título de la columna: con texto mientras no hay pasos, solo icono cuando ya los hay. */}
        {hasNotes && state.items !== null && !state.loadError && suggestMenu(state.items.length > 0)}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto rounded-b-surface">
        {state.busy === "generate" ? (
          <Status>Leyendo las notas… puede tardar hasta un minuto.</Status>
        ) : state.watching ? (
          <Status>La IA está leyendo la nota nueva…</Status>
        ) : null}

        {state.failure && (
          <div role="alert" className="space-y-2 border-b border-line bg-danger-soft px-4 py-3 text-sm text-danger">
            <p>{state.failure}</p>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs">Elige otro modelo o reintenta.</span>
              <button type="button" className={addBtn} onClick={() => void state.generate()} disabled={state.busy === "generate"}>
                Reintentar
              </button>
            </div>
          </div>
        )}

        {state.items === null ? (
          <StepRowsSkeleton />
        ) : state.loadError ? (
          <div role="alert" className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm text-danger">
            <p>No se pudieron cargar los pasos sugeridos.</p>
            <button type="button" className={addBtn} onClick={() => void state.load()}>Reintentar</button>
          </div>
        ) : count === 0 ? (
          state.busy !== "generate" && (
            <div className="px-4 py-4">
              <p className="text-sm text-text-secondary">
                {state.items.length > 0
                  ? "No quedan pasos por decidir."
                  : upcoming && !hasNotes
                    ? "Después de la reunión, la IA lee la nota y propone tareas, la próxima sesión y contactos."
                    : hasNotes
                      ? "Aún no hay pasos sugeridos para esta cita."
                      : "Cuando haya notas de la reunión, la IA propone los pasos."}
              </p>
            </div>
          )
        ) : (
          groups.map((group) => (
            <section key={group.type} aria-labelledby={`steps-${group.type}`} className="border-t border-line first:border-t-0">
              <div className="flex items-center justify-between gap-2 px-4 pb-0.5 pt-3">
                <h3 id={`steps-${group.type}`} className="text-xs font-semibold text-text-secondary">
                  {GROUP_TITLE[group.type]} · {group.items.length}
                </h3>
                {group.type === "TASK" && tasks.length > 1 && (
                  <button type="button" className={linkBtn} onClick={() => void state.acceptAllTasks()} disabled={state.busy !== null}>
                    {state.busy === "bulk" ? "Agregando…" : `Agregar las ${tasks.length} tareas`}
                  </button>
                )}
              </div>
              <ul>
                {group.items.map((s) => (
                  <Row key={s.id} s={s} state={state} today={today} />
                ))}
              </ul>
            </section>
          ))
        )}
      </div>

      {/* Pie de una línea, abajo de la columna: lo ya decidido (la fuente de los pasos va en el título). */}
      {state.decided.length > 0 && (
        <div className="border-t border-line px-4 py-2">
          <DecidedSummary state={state} />
        </div>
      )}
    </section>
  );
}

/** «3 ya decididas · 2 agregadas, 1 descartada», desplegable con enlace a lo que se creó. */
export function DecidedSummary({ state }: { state: SuggestionsState }) {
  const decided = state.decided;
  if (decided.length === 0) return null;
  // Una recomendación aceptada no agrega nada: cuenta como «leída», igual que en su fila.
  const read = decided.filter((s) => s.status === "ACCEPTED" && s.type === "SUGGESTION").length;
  const accepted = decided.filter((s) => s.status === "ACCEPTED").length - read;
  const dismissed = decided.length - accepted - read;
  const parts = [accepted ? `${accepted} ${accepted === 1 ? "agregada" : "agregadas"}` : null, read ? `${read} ${read === 1 ? "leída" : "leídas"}` : null, dismissed ? `${dismissed} ${dismissed === 1 ? "descartada" : "descartadas"}` : null]
    .filter(Boolean)
    .join(", ");
  return (
    <details>
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-control px-1 text-xs text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus lg:min-h-0">
        {decided.length} ya {decided.length === 1 ? "decidida" : "decididas"} · {parts}
      </summary>
      <ul className="mt-1 max-h-48 space-y-1 overflow-y-auto">
        {decided.map((s) => {
          const href = s.status === "ACCEPTED" ? resultHref(s.resultType, s.resultId) : null;
          return (
            <li key={s.id} className="flex flex-wrap items-center gap-2 py-1 text-sm">
              <HugeiconsIcon icon={CheckmarkCircle01Icon} size={14} aria-hidden="true" className={s.status === "ACCEPTED" ? "text-success" : "text-text-secondary"} />
              <span className={`min-w-0 flex-1 truncate ${s.status === "DISMISSED" ? "text-text-secondary line-through" : "text-text-primary"}`}>
                {TYPE_LABEL[s.type]}: {s.title}
              </span>
              <span className="text-xs text-text-secondary">{s.status === "DISMISSED" ? "Descartada" : s.type === "SUGGESTION" ? "Leída" : "Agregada"}</span>
              {/* Una tarea agregada se quita aquí después del aviso: se borra (si nadie la tocó) y el paso vuelve a «por decidir». */}
              {s.status === "ACCEPTED" && s.type === "TASK" && s.resultType === "Task" && s.resultId && (
                <button type="button" className={dangerLinkBtn} disabled={state.busy !== null} onClick={() => void state.unaccept([s])} aria-label={`Quitar la tarea: ${s.title}`}>
                  Quitar
                </button>
              )}
              {s.status === "DISMISSED" && (
                <button type="button" className={linkBtn} disabled={state.busy !== null} onClick={() => void state.restore(s)} aria-label={`Recuperar: ${s.title}`}>
                  Recuperar
                </button>
              )}
              {href && (
                <Link href={href} className="inline-flex min-h-11 items-center text-xs font-medium text-action-ink hover:underline lg:min-h-0">
                  {RESULT_LABEL[s.resultType ?? ""] ?? "Abrir"}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </details>
  );
}
