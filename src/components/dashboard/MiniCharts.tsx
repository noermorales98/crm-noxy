import type { WeekDayCount } from "@/src/lib/week-content";

// Gráficos pequeños de los widgets de Inicio, en HTML y sin librería. Solo pintan datos que el widget ya cargó. Cada valor va escrito:
// el color nunca es la única señal, y el lector de pantalla recibe el resumen en una frase.

export type SplitPart = { label: string; value: number; className: string };

function Legend({ parts, values }: { parts: SplitPart[]; values?: boolean }) {
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-text-secondary">
      {parts.map((p) => (
        <span key={p.label} className="inline-flex items-center gap-1.5">
          <span className={`size-2 shrink-0 rounded-sm ${p.className}`} />
          {values ? <span className="tabular-nums"><span className="font-semibold text-text-primary">{p.value}</span> {p.label}</span> : p.label}
        </span>
      ))}
    </span>
  );
}

/** Reparto de un total en una sola barra («2 pagadas · 1 pendiente»). Sin total no pinta nada. */
export function SplitBar({ parts, summary }: { parts: SplitPart[]; summary: string }) {
  if (parts.every((p) => p.value <= 0)) return null;
  return (
    <div data-chart role="img" aria-label={summary} className="space-y-2 border-b border-line px-3.5 py-3 sm:px-5">
      <span className="flex h-2 gap-0.5">
        {parts.filter((p) => p.value > 0).map((p) => (
          <span key={p.label} className={`min-w-1 rounded-full ${p.className}`} style={{ flexGrow: p.value, flexBasis: 0 }} />
        ))}
      </span>
      <Legend parts={parts} values />
    </div>
  );
}

const PLOT_PX = 56;
// Colores de estado fijos: el del tema puede ser rojo (Coral, Rosa) y confundirse con «Atrasadas».
const WEEK_PARTS = [
  { key: "published", label: "Publicadas", className: "bg-dot-green" },
  { key: "pending", label: "Pendientes", className: "bg-dot-blue" },
  { key: "overdue", label: "Atrasadas", className: "bg-danger" },
] as const;

/** Piezas por día de la semana, apiladas por estado, con el total sobre cada columna y hoy en negrita. */
export function WeekColumns({ days, summary }: { days: WeekDayCount[]; summary: string }) {
  const total = (d: WeekDayCount) => d.published + d.pending + d.overdue;
  const max = Math.max(0, ...days.map(total));
  if (max === 0) return null;
  const used = WEEK_PARTS.filter((p) => days.some((d) => d[p.key] > 0));
  return (
    <div data-chart role="img" aria-label={summary} className="space-y-2 border-b border-line px-3.5 py-3 sm:px-5">
      <span className="grid grid-cols-7 items-end gap-1.5">
        {days.map((d) => (
          <span key={d.key} className="flex min-w-0 flex-col items-center gap-1 text-xs tabular-nums text-text-secondary">
            {total(d) > 0 && <span className="font-semibold text-text-primary">{total(d)}</span>}
            <span className="flex w-full max-w-6 flex-col-reverse gap-0.5 border-b border-line">
              {WEEK_PARTS.map((p) =>
                d[p.key] > 0 ? <span key={p.key} className={`rounded-sm ${p.className}`} style={{ height: Math.max(4, Math.round((d[p.key] / max) * PLOT_PX)) }} /> : null,
              )}
            </span>
            <span className={d.isToday ? "font-bold text-text-primary" : undefined}>{d.label}</span>
          </span>
        ))}
      </span>
      <Legend parts={used.map((p) => ({ label: p.label, value: 0, className: p.className }))} />
    </div>
  );
}
