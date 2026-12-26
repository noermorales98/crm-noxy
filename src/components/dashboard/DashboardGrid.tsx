"use client";

import dynamic from "next/dynamic";
import { EmptyState, StatStrip, type StatItem } from "@/src/components/ui";
import { WIDGET_MAP, widgetSpanClass, WIDGET_GRID } from "@/src/lib/dashboardWidgets";
import { splitWidgets, widgetSpans } from "@/src/lib/dashboard-layout";
import { widgetLoadFailed } from "@/src/lib/widget-failure";
import type { DashboardData } from "@/src/lib/dashboardData";

// El arrastre (@hello-pangea/dnd) solo se descarga al pulsar «Personalizar».
const DashboardGridEdit = dynamic(() => import("@/src/components/dashboard/DashboardGridEdit"), {
  ssr: false,
  loading: () => <div aria-busy="true" className="min-h-40 animate-pulse rounded-surface border border-line bg-surface-elevated" />,
});

interface DashboardGridProps {
  widgetIds: string[];
  data: DashboardData;
  editMode: boolean;
  onReorder: (nextIds: string[]) => void;
  onRemove: (id: string) => void;
  /** Claves de datos cuya lectura falló: sus widgets dicen «No se pudo cargar» en vez de «No hay…» o un 0 (F26). */
  failedKeys?: string[];
  /** Widget que ya se pinta junto a «Hoy»: aquí no se repite. */
  companionId?: string | null;
}

function WidgetLoadError({ label }: { label: string }) {
  return (
    <div className="flex h-full min-h-24 flex-col justify-center gap-1 rounded-surface border border-line bg-surface-elevated px-4 py-3">
      <p className="text-sm font-semibold text-text-primary">{label}</p>
      <p className="text-sm text-danger">No se pudo cargar</p>
    </div>
  );
}

/** Un widget con su aviso de fallo: lo usan la rejilla y la fila de «Hoy». */
export function DashboardWidget({ id, data, failedKeys = [] }: { id: string; data: DashboardData; failedKeys?: string[] }) {
  const w = WIDGET_MAP[id];
  if (widgetLoadFailed(w.dataKeys, failedKeys, data as Record<string, unknown>)) return <WidgetLoadError label={w.label} />;
  return <>{w.render(data)}</>;
}

export function DashboardGrid({ widgetIds, data, editMode, onReorder, onRemove, failedKeys = [], companionId = null }: DashboardGridProps) {
  const failed = (id: string) => widgetLoadFailed(WIDGET_MAP[id].dataKeys, failedKeys, data as Record<string, unknown>);
  const { stats, others: all } = splitWidgets(widgetIds, WIDGET_MAP);
  const others = all.filter((id) => id !== companionId);

  if (!editMode) {
    if (stats.length === 0 && all.length === 0) {
      return (
        <div className="rounded-surface border border-line bg-surface-elevated">
          <EmptyState title="No hay widgets en tu Inicio" body="Pulsa «Personalizar» para agregar los que necesites." />
        </div>
      );
    }
    const statItems = stats.flatMap((id) => {
      const stat = WIDGET_MAP[id].stat?.(data);
      if (!stat) return [];
      const item: StatItem = { ...stat, icon: WIDGET_MAP[id].icon };
      // Sin datos por un fallo, un 0 inventado engaña: la cifra queda en «—» y lo dice.
      return [(failed(id) ? { ...item, value: "—", delta: undefined, flag: "No se pudo cargar", alert: true } : item) satisfies StatItem];
    });
    if (statItems.length === 0 && others.length === 0) return null;
    const spans = widgetSpans(others.map((id) => WIDGET_MAP[id].size));
    return (
      <div className="space-y-3 sm:space-y-4">
        {statItems.length > 0 && <StatStrip items={statItems} />}
        {others.length > 0 && (
          <div className={WIDGET_GRID}>
            {others.map((id, index) => {
              const w = WIDGET_MAP[id];
              return (
                <div key={w.id} className={widgetSpanClass(spans.base[index], spans.xl[index])}>
                  <DashboardWidget id={id} data={data} failedKeys={failedKeys} />
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return <DashboardGridEdit widgetIds={widgetIds} data={data} onReorder={onReorder} onRemove={onRemove} />;
}
