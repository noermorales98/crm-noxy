"use client";

import dynamic from "next/dynamic";
import { EmptyState, StatStrip, type StatItem } from "@/src/components/ui";
import { WIDGET_MAP, widgetSpanClass } from "@/src/lib/dashboardWidgets";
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
}

function WidgetLoadError({ label }: { label: string }) {
  return (
    <div className="flex h-full min-h-24 flex-col justify-center gap-1 rounded-surface border border-line bg-surface-elevated px-4 py-3">
      <p className="text-sm font-semibold text-text-primary">{label}</p>
      <p className="text-sm text-danger">No se pudo cargar</p>
    </div>
  );
}

export function DashboardGrid({ widgetIds, data, editMode, onReorder, onRemove, failedKeys = [] }: DashboardGridProps) {
  const failed = (id: string) => widgetLoadFailed(WIDGET_MAP[id].dataKeys, failedKeys, data as Record<string, unknown>);
  const { stats, others } = splitWidgets(widgetIds, WIDGET_MAP);

  if (!editMode) {
    if (stats.length === 0 && others.length === 0) {
      return (
        <div className="rounded-surface border border-line bg-surface-elevated">
          <EmptyState title="No hay widgets en tu Inicio" body="Pulsa «Personalizar» para agregar los que necesites." />
        </div>
      );
    }
    const statItems = stats.flatMap((id) => {
      const item = WIDGET_MAP[id].stat?.(data);
      if (!item) return [];
      // Sin datos por un fallo, un 0 inventado engaña: la cifra queda en «—» y lo dice.
      return [(failed(id) ? { ...item, value: "—", delta: undefined, flag: "No se pudo cargar", alert: true } : item) satisfies StatItem];
    });
    const spans = widgetSpans(others.map((id) => WIDGET_MAP[id].size));
    return (
      <div className="space-y-3 sm:space-y-4">
        {statItems.length > 0 && <StatStrip items={statItems} />}
        {others.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            {others.map((id, index) => {
              const w = WIDGET_MAP[id];
              return (
                <div key={w.id} className={widgetSpanClass(spans.base[index], spans.xl[index])}>
                  {failed(id) ? <WidgetLoadError label={w.label} /> : w.render(data)}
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
