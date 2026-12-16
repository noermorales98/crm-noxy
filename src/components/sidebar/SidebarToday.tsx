"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight01Icon, Calendar03Icon, CheckmarkCircle02Icon, Task01Icon } from "@hugeicons/core-free-icons";
import { dayKey, nextAppointment, suggestions, type SidebarSummary, type Tone } from "@/src/lib/sidebar-insights";

const DISMISSED_KEY = "noxy.sidebar.dismissed";
const TONE_DOT: Record<Tone, string> = { danger: "bg-danger", warning: "bg-warning", info: "bg-action-primary" };

function readDismissed(today: string): string[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(DISMISSED_KEY) ?? "null");
    return raw && raw.day === today && Array.isArray(raw.ids) ? raw.ids : [];
  } catch {
    return [];
  }
}

/**
 * Bloque «Hoy» al pie del sidebar: la próxima cita, una sola sugerencia (la más importante para el modo abierto)
 * y lo que queda del día. «Ahora no» la oculta hasta mañana y entra la siguiente. Sin nada pendiente, una línea tranquila.
 */
export default function SidebarToday({ summary, mode, onNavigate }: { summary: SidebarSummary | null; mode: string | null; onNavigate?: () => void }) {
  const now = new Date();
  const timeZone = summary?.timeZone ?? "America/Cancun";
  const today = dayKey(now, timeZone);
  const [dismissed, setDismissed] = useState<string[]>([]);
  useEffect(() => {
    setDismissed(readDismissed(today));
  }, [today]);

  if (!summary) return null;

  const dismiss = (id: string) => {
    const ids = [...dismissed, id];
    setDismissed(ids);
    try {
      window.localStorage.setItem(DISMISSED_KEY, JSON.stringify({ day: today, ids }));
    } catch {
      // Sin almacenamiento, se oculta solo en esta visita.
    }
  };

  const next = nextAppointment(summary, now);
  const suggestion = suggestions(summary, mode, now).find((item) => !dismissed.includes(item.id)) ?? null;
  const tasksToday = summary.tasks?.today ?? 0;
  const apptsToday = summary.appointments?.today.length ?? 0;
  const dateLabel = new Intl.DateTimeFormat("es-MX", { timeZone, weekday: "short", day: "numeric", month: "short" }).format(now);
  const time = (iso: string) => new Intl.DateTimeFormat("es-MX", { timeZone, hour: "numeric", minute: "2-digit" }).format(new Date(iso));
  const calm = !next && !suggestion;

  return (
    <section aria-label="Hoy" className="crm-enter mx-3 mb-3 flex flex-col gap-2.5 rounded-surface border border-line bg-surface-elevated p-3.5 [@media(max-height:760px)]:hidden">
      <div className="flex items-center gap-2 text-xs text-text-secondary">
        <span className="font-medium text-text-secondary-strong">Hoy</span>
        <span aria-hidden="true">·</span>
        <span className="truncate">{dateLabel}</span>
        <span className="ml-auto flex shrink-0 items-center gap-2">
          {tasksToday > 0 && (
            <Link href="/tasks" onClick={onNavigate} className="inline-flex items-center gap-1 rounded-full px-1 hover:text-text-primary" title={`${tasksToday} tareas para hoy`}>
              <HugeiconsIcon icon={Task01Icon} size={13} aria-hidden="true" />
              <span className="tabular-nums">{tasksToday}</span>
              <span className="sr-only">tareas para hoy</span>
            </Link>
          )}
          {apptsToday > 0 && (
            <Link href="/appointments" onClick={onNavigate} className="inline-flex items-center gap-1 rounded-full px-1 hover:text-text-primary" title={`${apptsToday} citas hoy`}>
              <HugeiconsIcon icon={Calendar03Icon} size={13} aria-hidden="true" />
              <span className="tabular-nums">{apptsToday}</span>
              <span className="sr-only">citas hoy</span>
            </Link>
          )}
        </span>
      </div>

      {next && (
        <Link href="/appointments" onClick={onNavigate} className="group flex min-h-9 items-center gap-2 rounded-control text-sm text-text-primary outline-none focus-visible:ring-2 focus-visible:ring-focus">
          <span className="shrink-0 rounded-md bg-nav-active px-1.5 py-0.5 text-xs font-semibold tabular-nums text-[var(--nav-active-ink)]">{time(next.startTime)}</span>
          <span className="min-w-0 truncate group-hover:underline">{next.label}</span>
        </Link>
      )}

      {suggestion && (
        // La clave reinicia la entrada: al descartar, la siguiente sugerencia sube suave en su lugar.
        <div key={suggestion.id} className="crm-enter flex flex-col gap-2 border-t border-line pt-2.5">
          <p className="flex gap-2.5 text-sm leading-relaxed text-text-primary">
            <span aria-hidden="true" className={`crm-pop mt-1.5 size-2 shrink-0 rounded-full ${TONE_DOT[suggestion.tone]}`} />
            <span className="line-clamp-3">{suggestion.text}</span>
          </p>
          <div className="flex items-center gap-1 pl-[18px]">
            <Link href={suggestion.href} onClick={onNavigate} className="group inline-flex min-h-8 items-center gap-1 rounded-control text-xs font-semibold text-action-ink outline-none hover:underline focus-visible:ring-2 focus-visible:ring-focus">
              {suggestion.action}
              <HugeiconsIcon icon={ArrowRight01Icon} size={13} aria-hidden="true" className="transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" />
            </Link>
            <button type="button" onClick={() => dismiss(suggestion.id)} className="ml-auto min-h-8 rounded-control px-1.5 text-xs text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus">
              Ahora no
            </button>
          </div>
        </div>
      )}

      {calm && (
        <p className="flex items-center gap-1.5 text-sm text-text-secondary">
          <HugeiconsIcon icon={CheckmarkCircle02Icon} size={15} aria-hidden="true" className="text-success" />
          Todo al día
        </p>
      )}
    </section>
  );
}
