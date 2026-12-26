"use client";

import { useCallback, useEffect, useReducer, useRef, useTransition, type RefObject } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { Calendar01Icon, Call02Icon, Flag01Icon, MegaphoneIcon, Task01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { useToast } from "@/src/context/ToastContext";
import { Button, buttonClass, cn } from "@/src/components/ui";
import { initialState, NOT_SAVED, reduce, visibleRows, type UndoInfo } from "@/src/lib/today-actions";
import { todayMoreTotal, todaySummaryLabel, type TodayModel, type TodayRow } from "@/src/lib/today";

const UNDO_WINDOW_MS = 6000;
// Columna de acción: ancho fijo desde 640 px, para que el cuándo quede en la misma línea con o sin acción.
const ACTION_COL = "flex shrink-0 justify-end sm:w-32";

async function send(url: string, init: RequestInit): Promise<Record<string, unknown> | null> {
  try {
    const res = await fetch(url, { headers: { "Content-Type": "application/json" }, ...init });
    if (!res.ok) return null;
    return (await res.json().catch(() => ({}))) as Record<string, unknown>;
  } catch {
    return null;
  }
}

const patchTask = (id: string, isCompleted: boolean) =>
  send("/api/tasks", { method: "PATCH", body: JSON.stringify({ id, isCompleted }) });
const postFollowUp = (id: string, body: object) =>
  send(`/api/deals/${id}/follow-up`, { method: "POST", body: JSON.stringify(body) });

const TYPE_LABEL: Record<TodayRow["source"], string> = {
  task: "Tarea",
  followUp: "Seguimiento",
  content: "Contenido",
  appointment: "Cita",
};

/** Icono y tono por tipo de fila: ayudan a distinguirlas de un vistazo; el tipo sigue escrito. */
const TYPE_ICON: Record<TodayRow["source"], { icon: typeof Task01Icon; className: string }> = {
  task: { icon: Task01Icon, className: "bg-tone-blue-soft text-tone-blue" },
  followUp: { icon: Call02Icon, className: "bg-tone-violet-soft text-tone-violet" },
  content: { icon: MegaphoneIcon, className: "bg-tone-orange-soft text-tone-orange" },
  appointment: { icon: Calendar01Icon, className: "bg-tone-green-soft text-tone-green" },
};

function typeLabel(row: TodayRow): string {
  return row.source === "task" && row.overdue ? "Tarea vencida" : TYPE_LABEL[row.source];
}

// Foco «aparcado»: perdido en body o en el título de la sección (tabIndex=-1, fuera del orden de tabulación),
// al que solo lo lleva este componente mientras espera la respuesta de una acción.
function isParked(active: Element | null, heading: HTMLElement | null): boolean {
  return !active || active === document.body || active === heading;
}

function TodayHeader({ headingRef, count }: { headingRef: RefObject<HTMLHeadingElement | null>; count?: string }) {
  return (
    <header className="flex min-h-12 items-center justify-between gap-3 border-b border-line px-3.5 sm:min-h-14 sm:px-5">
      <h2 ref={headingRef} id="today-heading" tabIndex={-1} className="text-base font-semibold text-text-primary outline-none">
        <HugeiconsIcon icon={Flag01Icon} size={18} aria-hidden="true" className="mr-2 inline-block align-[-3px] text-text-secondary" />
        Hoy
      </h2>
      {count ? <span className="text-xs font-medium tabular-nums text-text-secondary">{count}</span> : null}
    </header>
  );
}

/** «Reintentar» tras un fallo de carga: vuelve a pedir los datos de la página sin recargarla entera. */
function RetryButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button variant="secondary" size="sm" loading={pending} onClick={() => startTransition(() => router.refresh())}>
      Reintentar
    </Button>
  );
}

export function TodayStrip({ model }: { model: TodayModel | null }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  return (
    <section aria-labelledby="today-heading" className="h-full min-w-0 rounded-surface border border-line bg-surface-elevated">
      {model ? (
        <TodayBody model={model} headingRef={headingRef} />
      ) : (
        <>
          <TodayHeader headingRef={headingRef} />
          <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 sm:px-5">
            <p className="text-sm text-danger">No se pudo cargar Hoy</p>
            <RetryButton />
          </div>
        </>
      )}
    </section>
  );
}

function TodayBody({ model, headingRef }: { model: TodayModel; headingRef: RefObject<HTMLHeadingElement | null> }) {
  const { addToast } = useToast();
  const [state, dispatch] = useReducer(reduce, model.rows, initialState);
  const undoRef = useRef<HTMLSpanElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  // Último elemento enfocado dentro de la franja y fila cuyo botón debe recibir el foco al volver.
  const lastFocused = useRef<HTMLElement | null>(null);
  const focusKeyNext = useRef<string | null>(null);

  useEffect(() => {
    dispatch({ type: "reset", rows: model.rows });
  }, [model]);

  const last = state.last;
  const lastSeq = last?.seq;
  const lastBusy = last?.busy;
  useEffect(() => {
    if (lastSeq === undefined || lastBusy) return;
    const timer = setTimeout(() => dispatch({ type: "expire", seq: lastSeq }), UNDO_WINDOW_MS);
    return () => clearTimeout(timer);
  }, [lastSeq, lastBusy]);

  // La fila sale del DOM al marcarla: si el foco está aparcado, pasa a «Deshacer» para seguir con teclado.
  useEffect(() => {
    if (lastSeq === undefined) return;
    if (isParked(document.activeElement, headingRef.current)) undoRef.current?.querySelector("button")?.focus();
  }, [lastSeq, headingRef]);

  // Tras cada render: si el foco se perdió porque desapareció un control de la franja, se devuelve a un sitio útil
  // (el botón de la fila que volvió o, si no hay, el título de la sección). Si el foco está en otra parte, no se toca.
  useEffect(() => {
    const lost = isParked(document.activeElement, headingRef.current);
    const key = focusKeyNext.current;
    if (key) {
      const btn = rootRef.current?.querySelector<HTMLElement>(`li[data-key="${key}"] button`);
      if (btn && lost) {
        focusKeyNext.current = null;
        lastFocused.current = null;
        btn.focus();
        return;
      }
      if (btn) focusKeyNext.current = null;
    }
    const prev = lastFocused.current;
    if (prev && !prev.isConnected && lost && document.activeElement !== headingRef.current) {
      lastFocused.current = null;
      headingRef.current?.focus();
    }
  });

  const complete = useCallback(
    async (row: TodayRow) => {
      dispatch({ type: "markStart", key: row.key });
      const isTask = row.source === "task";
      const body = isTask ? await patchTask(row.id, true) : await postFollowUp(row.id, { action: "complete" });
      if (!body) {
        focusKeyNext.current = row.key;
        dispatch({ type: "markFail", key: row.key });
        return;
      }
      const message = isTask ? "Tarea hecha" : "Seguimiento hecho";
      const undo: UndoInfo = isTask
        ? {}
        : { previousFollowUpAt: (body.previousFollowUpAt as string | null) ?? null, activityId: body.activityId as string };
      dispatch({ type: "markOk", key: row.key, message, undo });
      addToast(message, "success");
    },
    [addToast],
  );

  const undo = useCallback(async () => {
    if (!last || last.busy) return;
    const row = model.rows.find((r) => r.key === last.key);
    if (!row) return;
    const key = last.key;
    dispatch({ type: "undoStart", key });
    const ok =
      row.source === "task"
        ? await patchTask(row.id, false)
        : await postFollowUp(row.id, { action: "undo", ...last.undo });
    if (ok) focusKeyNext.current = key;
    dispatch(ok ? { type: "undoOk", key } : { type: "undoFail", key });
  }, [last, model.rows]);

  const rows = visibleRows(state);
  const showEmpty = rows.length === 0 && model.failed.length === 0 && model.more.length === 0;

  return (
    <div ref={rootRef} className="flex h-full flex-col" onFocus={(e) => (lastFocused.current = e.target as HTMLElement)}>
      <TodayHeader headingRef={headingRef} // Con una fuente fallida el total sería incompleto y engañoso: no se muestra.
        count={model.failed.length > 0 ? undefined : todaySummaryLabel(rows, todayMoreTotal(model.more))} />
      <div role="status" aria-live="polite" className="flex min-h-0 flex-wrap items-center gap-3 px-3.5 text-sm text-text-secondary sm:px-5">
        {state.notice && <span key={state.noticeSeq} className={cn("py-2", state.notice === NOT_SAVED && "font-semibold text-danger")}>{state.notice}</span>}
        {last && (
          <span ref={undoRef}>
            <Button variant="secondary" size="sm" onClick={undo} loading={last.busy}>
              Deshacer
            </Button>
          </span>
        )}
      </div>
      {rows.length > 0 && (
        <ul>
          {rows.map((row) => {
            const pending = state.pending.includes(row.key);
            return (
              <li key={row.key} data-key={row.key} className="flex items-center gap-3 border-b border-line px-3.5 last:border-b-0 sm:px-5">
                <span aria-hidden="true" className={cn("flex size-8 shrink-0 items-center justify-center rounded-control", TYPE_ICON[row.source].className)}>
                  <HugeiconsIcon icon={TYPE_ICON[row.source].icon} size={16} />
                </span>
                <Link
                  href={row.href}
                  className="flex min-h-11 lg:min-h-10 min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-control py-2 hover:underline sm:flex-row sm:items-center sm:gap-3"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs text-text-secondary">
                      {typeLabel(row)}
                    </span>{" "}
                    <span className="block text-sm font-semibold text-text-primary max-sm:line-clamp-2 sm:truncate xl:line-clamp-2 xl:whitespace-normal">{row.title}</span>
                  </span>{" "}
                  <span className={cn("shrink-0 text-xs", row.overdue ? "font-semibold text-danger" : "text-text-secondary")}>
                    {row.when}
                  </span>
                </Link>
                {row.canComplete ? (
                  <span className={ACTION_COL}>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="max-sm:w-11 max-sm:px-0"
                      disabled={pending}
                      aria-label={`Marcar hecho: ${row.title}`}
                      onClick={() => complete(row)}
                    >
                      <HugeiconsIcon icon={Tick02Icon} size={18} className="sm:hidden" aria-hidden="true" />
                      <span className="max-sm:sr-only">Marcar hecho</span>
                    </Button>
                  </span>
                ) : row.actionLabel ? (
                  // En móvil la fila entera ya es el enlace: la acción solo aparece desde sm, para no quitarle ancho al título.
                  <span className={cn(ACTION_COL, "max-sm:hidden")}>
                    <Link
                      href={row.href}
                      aria-label={`${row.actionLabel}: ${row.title}`}
                      // El destino ya es la fila entera (el enlace de arriba): aquí no hay segunda parada de Tab.
                      tabIndex={-1}
                      className={buttonClass({ variant: "secondary", size: "sm" })}
                    >
                      {row.actionLabel}
                    </Link>
                  </span>
                ) : (
                  <span aria-hidden="true" className={cn(ACTION_COL, "max-sm:hidden")} />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {showEmpty && (
        // Centrado en el alto que deje el widget de al lado; el icono aparece y se traza una sola vez.
        <div className="flex flex-1 flex-col items-center justify-center px-3.5 py-8 text-center sm:px-5">
          <span aria-hidden="true" className="crm-pop mb-3 flex size-14 items-center justify-center rounded-full bg-tone-green-soft text-tone-green">
            <HugeiconsIcon icon={Tick02Icon} size={28} strokeWidth={2} className="crm-tick-in" />
          </span>
          <p className="text-base font-semibold text-text-primary">Estás al día</p>
          {model.nextAppointment && (
            <p className="mt-1 w-full break-words text-sm text-text-secondary">
              Próxima cita:{" "}
              <Link href={model.nextAppointment.href} className="font-semibold text-action-ink hover:underline">
                {model.nextAppointment.title}
              </Link>{" "}
              · {model.nextAppointment.when}
            </p>
          )}
        </div>
      )}
      {model.failed.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2 sm:px-5">
          <ul>
            {model.failed.map((f) => (
              <li key={f.source} className="text-sm text-danger">
                No se pudieron cargar {f.label}
              </li>
            ))}
          </ul>
          <RetryButton />
        </div>
      )}
      {model.more.length > 0 && (
        <ul className="flex flex-wrap gap-x-4 px-3.5 sm:px-5">
          {model.more.map((m) => (
            <li key={m.source}>
              <Link href={m.href} className="inline-flex min-h-11 lg:min-h-10 items-center rounded-control text-sm font-semibold text-action-ink hover:underline">
                {m.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
