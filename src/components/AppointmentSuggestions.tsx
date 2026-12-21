"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { AiIdeaIcon, Alert02Icon, Calendar03Icon, CheckmarkCircle01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { buttonClass } from "@/src/components/ui";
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

// «Agregar», «Agendar», «Crear», «Entendido» y «Reintentar»: el botón secundario del CRM (DESIGN.md › Buttons).
const addBtn = buttonClass({ variant: "secondary", size: "sm" });
const quietBtn =
  "crm-press inline-flex min-h-11 shrink-0 items-center rounded-control px-2.5 text-xs font-medium text-text-secondary outline-none hover:bg-nav-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-50 lg:h-8 lg:min-h-0!";
const linkBtn =
  "crm-press inline-flex min-h-11 items-center gap-1.5 rounded-control px-2 text-sm font-semibold text-action-ink outline-none hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-50 lg:min-h-9";

const text = (value: unknown) => (typeof value === "string" && value ? value : null);

/** Fecha de la sugerencia, legible, y si ya pasó. */
function when(s: Suggestion, today: string): { line: string; overdue: boolean } | null {
  const p = s.payload;
  if (s.type === "TASK") {
    const due = text(p.dueDate) ? formatDueDate(text(p.dueDate)!, today) : null;
    return due ? { line: due.overdue ? `Vencía el ${due.label}` : `Para el ${due.label}`, overdue: due.overdue } : null;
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

  /** Decide una sugerencia en el servidor. Devuelve si se aplicó; `quiet` calla el aviso (lo da quien decide en bloque). */
  const send = async (s: Suggestion, action: "accept" | "dismiss", quiet = false) => {
    try {
      const res = await fetch(`/api/appointments/${appointmentId}/suggestions/${s.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) {
        addToast(data.error ?? "No se pudo completar la acción.", "error");
        return false;
      }
      if (!quiet) addToast(action === "accept" ? (data.message ?? "Paso agregado.") : "Paso descartado.", "success");
      return true;
    } catch {
      addToast("Error de red.", "error");
      return false;
    }
  };

  const decide = async (s: Suggestion, action: "accept" | "dismiss") => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(`${action}-${s.id}`);
    try {
      await send(s, action);
      await load();
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  };

  /** Agrega todas las tareas pendientes, una tras otra; se detiene en el primer error y avisa cuántas se crearon. */
  const acceptAllTasks = async () => {
    if (inFlight.current) return;
    const tasks = (items ?? []).filter((s) => s.status === "PENDING" && s.type === "TASK");
    if (tasks.length === 0) return;
    inFlight.current = true;
    setBusy("bulk");
    let created = 0;
    try {
      for (const task of tasks) {
        if (!(await send(task, "accept", true))) break;
        created += 1;
      }
      if (created > 0) addToast(created === 1 ? "1 tarea creada." : `${created} tareas creadas.`, "success");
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
    acceptAllTasks,
  };
}

export type SuggestionsState = ReturnType<typeof useAppointmentSuggestions>;

function Row({ s, state, today }: { s: Suggestion; state: SuggestionsState; today: string }) {
  const info = when(s, today);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line px-4 py-2.5 first:border-t-0 sm:flex-nowrap">
      <div className="min-w-0 flex-1 basis-full sm:basis-auto">
        <p className="text-sm font-medium leading-snug text-text-primary">{s.title}</p>
        {s.detail && <p className="line-clamp-1 text-xs text-text-secondary" title={s.detail}>{s.detail}</p>}
      </div>
      {info && (
        <span className={`inline-flex shrink-0 items-center gap-1 text-xs tabular-nums ${info.overdue ? "font-medium text-danger" : "text-text-secondary"}`}>
          {info.overdue && <HugeiconsIcon icon={Alert02Icon} size={12} aria-hidden="true" />}
          {info.line}
        </span>
      )}
      <div className="flex shrink-0 items-center gap-1 max-sm:ml-auto">
        <button type="button" className={addBtn} disabled={state.busy !== null} onClick={() => state.decide(s, "accept")} aria-label={`${ADD_LABEL[s.type]}: ${s.title}`}>
          {ADD_LABEL[s.type]}
        </button>
        <button type="button" className={quietBtn} disabled={state.busy !== null} onClick={() => state.decide(s, "dismiss")} aria-label={`Descartar: ${s.title}`}>
          Descartar
        </button>
      </div>
    </li>
  );
}

function Status({ children }: { children: string }) {
  return (
    <p role="status" className="flex items-center gap-2 px-4 py-3 text-sm font-medium text-action-ink">
      <span aria-hidden="true" className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />
      {children}
    </p>
  );
}

/**
 * Contenido de la fase «Después»: el aviso de resultado (si falta), los pasos por decidir agrupados (tareas, contactos,
 * recomendaciones; las citas van a la tarjeta «Próxima sesión»), «Agregar las N tareas» y las ya decididas.
 */
export function NextSteps({ state, sourceLabel, resultPrompt, hasNotes }: { state: SuggestionsState; sourceLabel: string | null; resultPrompt?: ReactNode; hasNotes: boolean }) {
  const today = localToday();
  const rows = state.pending.filter((s) => s.type !== "APPOINTMENT");
  const tasks = rows.filter((s) => s.type === "TASK");
  const groups = groupByKind(rows) as { type: "TASK" | "CONTACT" | "SUGGESTION"; items: Suggestion[] }[];

  return (
    <div className="overflow-hidden rounded-surface border border-line bg-surface-elevated">
      {resultPrompt}
      {state.busy === "generate" ? (
        <Status>Leyendo las notas… puede tardar hasta un minuto.</Status>
      ) : state.watching ? (
        <Status>La IA está leyendo la nota nueva…</Status>
      ) : null}

      {state.failure && (
        <div role="alert" className="space-y-2 border-b border-line bg-danger-soft px-4 py-3 text-sm text-danger">
          <p>{state.failure}</p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs">Elige otro modelo en «Más» o reintenta.</span>
            <button type="button" className={addBtn} onClick={() => void state.generate()} disabled={state.busy === "generate"}>
              Reintentar
            </button>
          </div>
        </div>
      )}

      {state.items === null ? (
        <p role="status" className="px-4 py-4 text-sm text-text-secondary">Cargando los pasos…</p>
      ) : state.loadError ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 px-4 py-3 text-sm text-danger">
          <p>No se pudieron cargar los pasos sugeridos.</p>
          <button type="button" className={addBtn} onClick={() => void state.load()}>Reintentar</button>
        </div>
      ) : rows.length === 0 ? (
        state.busy !== "generate" && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
            <p className="text-sm text-text-secondary">
              {state.nextSessions.length > 0 ? "Solo queda decidir la próxima sesión." : state.items.length > 0 ? "No quedan pasos por decidir." : hasNotes ? "Aún no hay pasos sugeridos para esta cita." : "Cuando haya notas de la reunión, la IA propone los pasos."}
            </p>
            {hasNotes && (
              <button type="button" className={linkBtn} onClick={() => void state.generate()} disabled={state.busy !== null}>
                <HugeiconsIcon icon={AiIdeaIcon} size={16} aria-hidden="true" />
                Sugerir pasos
              </button>
            )}
          </div>
        )
      ) : (
        <>
          {groups.map((group) => (
            <section key={group.type} aria-labelledby={`steps-${group.type}`} className="border-t border-line first:border-t-0">
              <h3 id={`steps-${group.type}`} className="px-4 pb-1 pt-3 text-xs font-semibold text-text-secondary">
                {GROUP_LABEL[group.type]} · {group.items.length}
              </h3>
              <ul>
                {group.items.map((s) => (
                  <Row key={s.id} s={s} state={state} today={today} />
                ))}
              </ul>
            </section>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2">
            <p className="text-xs text-text-secondary">{sourceLabel ? `Sugeridos a partir de ${sourceLabel}` : "Sugeridos por la IA a partir de las notas"}</p>
            {tasks.length > 1 && (
              <button type="button" className={linkBtn} onClick={() => void state.acceptAllTasks()} disabled={state.busy !== null}>
                <HugeiconsIcon icon={Tick02Icon} size={16} aria-hidden="true" />
                {state.busy === "bulk" ? "Agregando…" : `Agregar las ${tasks.length} tareas`}
              </button>
            )}
          </div>
        </>
      )}
    </div>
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
    <details className="mt-2">
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-control px-1 text-xs text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus lg:min-h-0">
        {decided.length} ya {decided.length === 1 ? "decidida" : "decididas"} · {parts}
      </summary>
      <ul className="mt-1 space-y-1 rounded-surface border border-line bg-surface-elevated px-4 py-2">
        {decided.map((s) => {
          const href = s.status === "ACCEPTED" ? resultHref(s.resultType, s.resultId) : null;
          return (
            <li key={s.id} className="flex flex-wrap items-center gap-2 py-1 text-sm">
              <HugeiconsIcon icon={CheckmarkCircle01Icon} size={14} aria-hidden="true" className={s.status === "ACCEPTED" ? "text-success" : "text-text-secondary"} />
              <span className={`min-w-0 flex-1 truncate ${s.status === "DISMISSED" ? "text-text-secondary line-through" : "text-text-primary"}`}>
                {TYPE_LABEL[s.type]}: {s.title}
              </span>
              <span className="text-xs text-text-secondary">{s.status === "DISMISSED" ? "Descartada" : s.type === "SUGGESTION" ? "Leída" : "Agregada"}</span>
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

/** Tarjeta «Próxima sesión»: la cita de seguimiento que propone la IA, con «Agendar». Una con fecha pasada no se agenda. */
export function NextSessionCard({ state, headingId = "next-session-title" }: { state: SuggestionsState; headingId?: string }) {
  const today = localToday();
  if (state.nextSessions.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className="rounded-surface border border-line bg-surface-elevated p-4">
      <h2 id={headingId} className="text-xs font-semibold text-text-secondary">
        {state.nextSessions.length === 1 ? "Próxima sesión" : `Próximas sesiones · ${state.nextSessions.length}`}
      </h2>
      <ul className="mt-2 space-y-4">
        {state.nextSessions.map((s) => {
          const info = when(s, today);
          return (
            <li key={s.id} className="space-y-2">
              <p className="text-base font-semibold leading-snug text-text-primary">{s.title}</p>
              {info && <p className={`text-sm tabular-nums ${info.overdue ? "font-medium text-danger" : "text-text-secondary-strong"}`}>{info.overdue ? `Ya pasó: ${info.line}` : info.line}</p>}
              {s.detail && <p className="text-xs leading-relaxed text-text-secondary">{s.detail}</p>}
              <div className="flex flex-wrap gap-2 pt-1">
                {info?.overdue ? (
                  <span className="text-xs text-text-secondary">Descártala o agéndala a mano.</span>
                ) : (
                  <button type="button" className={`${addBtn} flex-1 justify-center gap-1.5`} disabled={state.busy !== null} onClick={() => state.decide(s, "accept")} aria-label={`Agendar: ${s.title}`}>
                    <HugeiconsIcon icon={Calendar03Icon} size={14} aria-hidden="true" />
                    Agendar
                  </button>
                )}
                <button type="button" className={quietBtn} disabled={state.busy !== null} onClick={() => state.decide(s, "dismiss")} aria-label={`Descartar: ${s.title}`}>
                  Descartar
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
