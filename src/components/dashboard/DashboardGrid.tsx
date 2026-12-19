"use client";

import dynamic from "next/dynamic";
import { EmptyState, StatStrip, type StatItem } from "@/src/components/ui";
import { WIDGET_MAP, widgetSizeClass } from "@/src/lib/dashboardWidgets";
import { splitWidgets } from "@/src/lib/dashboard-layout";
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
}

export function DashboardGrid({ widgetIds, data, editMode, onReorder, onRemove }: DashboardGridProps) {
  const { stats, others } = splitWidgets(widgetIds, WIDGET_MAP);

  if (!editMode) {
    if (stats.length === 0 && others.length === 0) {
      return (
        <div className="rounded-surface border border-line bg-surface-elevated">
          <EmptyState title="No hay widgets en tu dashboard" body="Pulsa «Personalizar» para agregar los que necesites." />
        </div>
      );
    }
    const statItems = stats.flatMap((id) => {
      const item = WIDGET_MAP[id].stat?.(data);
      return item ? [item satisfies StatItem] : [];
    });
    return (
      <div className="space-y-3 sm:space-y-4">
        {statItems.length > 0 && <StatStrip items={statItems} />}
        {others.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            {others.map((id) => {
              const w = WIDGET_MAP[id];
              return (
                <div key={w.id} className={widgetSizeClass(w.size)}>
                  {w.render(data)}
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
