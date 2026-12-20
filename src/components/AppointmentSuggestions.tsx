"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Chip } from "@/src/components/ui";
import { useToast } from "@/src/context/ToastContext";
import { onAppointmentAction, reportAppointmentBusy } from "@/src/lib/appointment-actions";
import { modelFromTarget, readSuggestionModel, storeSuggestionModel } from "@/src/lib/suggestion-model";
import { formatDueDate, groupByKind, localToday, resultHref } from "@/src/lib/appointment-detail";

type Suggestion = {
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
const GROUP_LABEL: Record<Suggestion["type"], string> = { TASK: "Tareas", APPOINTMENT: "Citas de seguimiento", CONTACT: "Contactos nuevos", SUGGESTION: "Recomendaciones" };
// Una recomendación no crea nada en el CRM: aceptarla solo la da por leída.
const ADD_LABEL: Record<Suggestion["type"], string> = { TASK: "Agregar tarea", APPOINTMENT: "Agendar cita", CONTACT: "Crear contacto", SUGGESTION: "Entendido" };
const RESULT_LABEL: Record<string, string> = { Task: "Abrir la tarea", Appointment: "Abrir la cita", Contact: "Abrir el contacto" };

const quietBtn =
  "crm-press inline-flex min-h-11 items-center rounded-control px-3 text-xs font-medium text-text-secondary hover:bg-nav-hover hover:text-text-primary disabled:opacity-50 lg:h-8 lg:min-h-0!";
const smallBtn =
  "crm-press inline-flex min-h-11 items-center rounded-control border border-line bg-surface-elevated px-3 text-xs font-semibold text-text-primary hover:bg-surface-sidebar disabled:opacity-50 lg:h-8 lg:min-h-0!";

const text = (value: unknown) => (typeof value === "string" && value ? value : null);

/** Datos de la sugerencia en una línea, con fechas legibles; `overdue` marca una fecha que ya pasó. */
function facts(s: Suggestion, today: string): { line: string; overdue: boolean } | null {
  const p = s.payload;
  if (s.type === "TASK") {
    const due = text(p.dueDate) ? formatDueDate(text(p.dueDate)!, today) : null;
    return due ? { line: due.overdue ? `Vencía el ${due.label}` : `Para el ${due.label}`, overdue: due.overdue } : null;
  }
  if (s.type === "APPOINTMENT") {
    const date = text(p.date) ? formatDueDate(text(p.date)!, today) : null;
    const parts = [date?.label ?? text(p.date), text(p.time), `${typeof p.durationMinutes === "number" ? p.durationMinutes : 30} min`].filter(Boolean);
    return { line: date?.overdue ? `Ya pasó: ${parts.join(" · ")}` : parts.join(" · "), overdue: Boolean(date?.overdue) };
  }
  if (s.type === "CONTACT") {
    const line = [text(p.email), text(p.phone), text(p.company)].filter(Boolean).join(" · ");
    return line ? { line, overdue: false } : null;
  }
  return null;
}

/** Sugerencias de la IA para la cita: se listan, y el usuario decide cuáles agregar al CRM y cuáles descartar. */
export function AppointmentSuggestions({ appointmentId, onPendingCount }: { appointmentId: string; onPendingCount?: (count: number) => void }) {
  const { addToast } = useToast();
  const [items, setItems] = useState<Suggestion[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  // Fallo de la IA que se puede resolver cambiando de modelo: se muestra con el motivo y un botón para reintentar.
  const [failure, setFailure] = useState<string | null>(null);
  // Tras cambiar las notas la IA genera sola: se consulta cada pocos segundos (máx. 1 minuto) hasta que lleguen.
  const [watching, setWatching] = useState(false);
  const baseline = useRef(0);
  const inFlight = useRef(false); // un doble clic rápido no envía dos veces
  const loadSeq = useRef(0); // una carga vieja no pisa a una más reciente

  const load = useCallback(async () => {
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

  useEffect(() => {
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
      addToast(`La IA agregó ${items.length - baseline.current} sugerencias nuevas.`, "success");
      setWatching(false);
    }
  }, [items, watching, addToast]);

  const generate = async (modelId: string = readSuggestionModel()) => {
    if (inFlight.current) return;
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
        const message = data.error ?? "No se pudieron generar sugerencias.";
        // Un fallo del proveedor o del modelo (502/503) se resuelve cambiando de modelo: queda a la vista con el motivo.
        if (res.status === 502 || res.status === 503) setFailure(message);
        else addToast(message, "error");
      } else {
        if (data.fellBack) addToast("El modelo elegido falló y se usó un modelo ligero de NVIDIA.", "info");
        addToast(data.created ? `${data.created} sugerencias nuevas.` : data.total ? "No hay sugerencias nuevas: la IA repitió las que ya tienes." : "La IA no encontró nada que sugerir en las notas.", "success");
      }
      await load();
    } catch {
      addToast("Error de red.", "error");
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  };

  const decide = async (s: Suggestion, action: "accept" | "dismiss") => {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(`${action}-${s.id}`);
    try {
      const res = await fetch(`/api/appointments/${appointmentId}/suggestions/${s.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
      const data = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
      if (!res.ok) addToast(data.error ?? "No se pudo completar la acción.", "error");
      else addToast(action === "accept" ? (data.message ?? "Sugerencia agregada.") : "Sugerencia descartada.", "success");
      await load();
    } catch {
      addToast("Error de red.", "error");
    } finally {
      inFlight.current = false;
      setBusy(null);
    }
  };

  // La barra de la cita pide «Sugerir con IA» (con el modelo que eligió); el estado vuelve a su botón.
  const generateRef = useRef(generate);
  generateRef.current = generate;
  useEffect(() => onAppointmentAction((action, target) => action === "generate" && void generateRef.current(modelFromTarget(target))), []);
  useEffect(() => reportAppointmentBusy("generate", busy === "generate"), [busy]);

  const pending = (items ?? []).filter((s) => s.status === "PENDING");
  const decided = (items ?? []).filter((s) => s.status !== "PENDING");
  const today = localToday();
  // La página muestra el recuento en móvil, donde el panel queda debajo de las notas.
  useEffect(() => {
    onPendingCount?.(pending.length);
    return () => onPendingCount?.(0); // al cambiar de cita no queda el número de la anterior
  }, [pending.length, onPendingCount]);

  return (
    <section aria-labelledby="suggestions-title" className="space-y-3 p-4 pb-24">
      <h2 id="suggestions-title" className="text-sm font-semibold text-text-primary">
        Sugerencias de la IA{pending.length > 0 && <span className="font-normal text-text-secondary"> · {pending.length} por revisar</span>}
      </h2>
      {busy === "generate" ? (
        <p role="status" className="flex items-center gap-2 text-xs font-medium text-action-ink">
          <span aria-hidden="true" className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />
          Leyendo las notas… puede tardar hasta un minuto.
        </p>
      ) : watching ? (
        <p role="status" className="flex items-center gap-2 text-xs font-medium text-action-ink">
          <span aria-hidden="true" className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" />
          La IA está leyendo la nota nueva…
        </p>
      ) : null}

      {failure && (
        <div role="alert" className="space-y-2 rounded-control border border-danger/40 bg-danger-soft p-3 text-sm text-danger">
          <p>{failure}</p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs">Elige otro modelo en «Sugerir con IA», arriba, o reintenta.</span>
            <button type="button" className={smallBtn} onClick={() => void generate()} disabled={busy === "generate"}>
              Reintentar con este modelo
            </button>
          </div>
        </div>
      )}

      {items === null ? (
        <p className="text-sm text-text-secondary">Cargando…</p>
      ) : loadError ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-danger">
          <p>No se pudieron cargar las sugerencias.</p>
          <button type="button" className={smallBtn} onClick={() => void load()}>Reintentar</button>
        </div>
      ) : pending.length === 0 ? (
        <p className="text-sm text-text-secondary">{items.length ? "No quedan sugerencias pendientes." : "Aún no hay sugerencias. Se crean solas al agregar una nota, o con «Sugerir con IA», arriba."}</p>
      ) : (
        // Agrupadas por tipo: el tipo se dice una vez en el subtítulo, no en cada sugerencia.
        <div className="space-y-4">
          {groupByKind(pending).map((group) => (
            <section key={group.type} aria-labelledby={`suggestions-${group.type}`}>
              <h3 id={`suggestions-${group.type}`} className="text-xs font-semibold text-text-secondary">
                {GROUP_LABEL[group.type]} · {group.items.length}
              </h3>
              <ul className="divide-y divide-line">
                {group.items.map((s) => {
                  const info = facts(s, today);
                  return (
                    <li key={s.id} className="space-y-2 py-3">
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-semibold leading-snug text-text-primary">{s.title}</p>
                        {s.detail && <p className="text-xs leading-relaxed text-text-secondary">{s.detail}</p>}
                        {info && <p className={`text-xs tabular-nums ${info.overdue ? "font-medium text-danger" : "text-text-secondary"}`}>{info.line}</p>}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Una cita sugerida con fecha pasada no se puede agendar: el servidor la rechaza. Se dice antes de pulsar. */}
                        {s.type === "APPOINTMENT" && info?.overdue ? (
                          <span className="text-xs text-text-secondary">Descártala o agéndala a mano.</span>
                        ) : (
                          <button type="button" className={smallBtn} disabled={busy !== null} onClick={() => decide(s, "accept")}>{ADD_LABEL[s.type]}</button>
                        )}
                        <button type="button" className={quietBtn} disabled={busy !== null} onClick={() => decide(s, "dismiss")}>Descartar</button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {decided.length > 0 && (
        <details>
          <summary className="cursor-pointer text-xs font-semibold text-text-secondary">Ya decididas ({decided.length})</summary>
          <ul className="mt-2 space-y-1">
            {decided.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-2 text-sm text-text-secondary">
                <Chip tone={s.status === "ACCEPTED" ? "done" : "neutral"}>{s.status === "DISMISSED" ? "Descartada" : s.type === "SUGGESTION" ? "Leída" : "Agregada"}</Chip>
                <span className="min-w-0 flex-1 truncate">{TYPE_LABEL[s.type]}: {s.title}</span>
                {s.status === "ACCEPTED" && resultHref(s.resultType, s.resultId) && (
                  <Link href={resultHref(s.resultType, s.resultId)!} className="inline-flex min-h-11 items-center text-xs font-medium text-action-ink hover:underline lg:min-h-0">
                    {RESULT_LABEL[s.resultType ?? ""] ?? "Abrir"}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
