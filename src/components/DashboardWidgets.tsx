"use client";
import { useState, useEffect, useId, useRef, type KeyboardEvent } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { TAB_MAP } from "@/src/lib/dashboardTabs";
import { nextTabIndex } from "@/src/lib/tab-keys";
import { Button, EmptyState, ErrorState } from "@/src/components/ui";
import { widgetLoadFailed } from "@/src/lib/widget-failure";
import type { DashboardData } from "@/src/lib/dashboardData";

// El arrastre (@hello-pangea/dnd) solo se descarga al pulsar «Personalizar».
const DashboardTabsEdit = dynamic(() => import("@/src/components/dashboard/DashboardTabsEdit"), {
  ssr: false,
  loading: () => <div aria-busy="true" className="h-14 animate-pulse" />,
});

interface DashboardTabsTableProps {
  tabIds: string[];
  data: DashboardData;
  editMode: boolean;
  onReorder: (nextIds: string[]) => void;
  onRemove: (id: string) => void;
  /** Abre el panel para agregar pestañas; la tabla vacía lo ofrece en edición. */
  onAdd?: () => void;
  /** Claves de datos cuya lectura falló: su pestaña dice «No se pudo cargar» en vez de una tabla vacía (F26). */
  failedKeys?: string[];
}

export function DashboardTabsTable({ tabIds, data, editMode, onReorder, onRemove, onAdd, failedKeys = [] }: DashboardTabsTableProps) {
  const tabs = tabIds.map((id) => TAB_MAP[id]).filter(Boolean);
  const [activeTab, setActiveTab] = useState<string | undefined>(tabs[0]?.id);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  // Ids propios de esta instancia: dos tablas en la misma página no chocan.
  const uid = useId();
  const panelId = `${uid}-panel`;

  useEffect(() => {
    if (!tabs.find((t) => t.id === activeTab)) {
      setActiveTab(tabs[0]?.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabIds]);

  // Patrón de pestañas: una sola parada de Tab (la activa); las flechas, Inicio y Fin cambian de pestaña y llevan el foco.
  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = nextTabIndex(event.key, index, tabs.length);
    if (next === null) return;
    event.preventDefault();
    setActiveTab(tabs[next].id);
    tabRefs.current[next]?.focus();
  }

  // Fuera del modo «Personalizar», sin pestañas no se pinta nada (un bloque vacío solo estorba).
  if (tabs.length === 0 && !editMode) return null;
  if (tabs.length === 0) {
    return (
      <div className="rounded-surface border border-line bg-surface-elevated">
        <EmptyState
          title="No hay pestañas en la tabla"
          body="Agrega las que necesites."
          action={
            onAdd ? (
              <Button type="button" variant="secondary" onClick={onAdd}>
                Agregar pestañas
              </Button>
            ) : undefined
          }
        />
      </div>
    );
  }

  const activeTabData = tabs.find((t) => t.id === activeTab) ?? tabs[0];

  return (
    <div className="overflow-hidden rounded-surface border border-line bg-surface-elevated">
      <div className="relative flex items-center overflow-x-auto border-b border-line px-2">
        {editMode ? (
          <DashboardTabsEdit tabIds={tabIds} onReorder={onReorder} onRemove={onRemove} />
        ) : (
          <div role="tablist" aria-label="Tablas de Inicio" className="flex items-center">
            {tabs.map((tab, index) => {
              const count = tab.count(data);
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[index] = el;
                  }}
                  id={`${uid}-tab-${tab.id}`}
                  role="tab"
                  type="button"
                  aria-selected={activeTabData.id === tab.id}
                  aria-controls={panelId}
                  tabIndex={activeTabData.id === tab.id ? 0 : -1}
                  onClick={() => setActiveTab(tab.id)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  className={`flex items-center gap-2 px-4 py-4 text-sm font-medium whitespace-nowrap transition-colors border-b-2 ${
                    activeTabData.id === tab.id
                      ? "border-action-ink text-text-primary"
                      : "border-transparent text-text-secondary hover:text-text-primary hover:border-line"
                  }`}
                >
                  <HugeiconsIcon icon={tab.icon} size={14} />
                  {tab.label}
                  {count > 0 && (
                    <span
                      className={`text-xs font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                        activeTabData.id === tab.id ? "bg-action-primary text-action-primary-foreground" : "bg-nav-active text-text-secondary"
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
        {!editMode && (
          <div className="ml-auto pr-4 shrink-0">
            <Link href={activeTabData.href} className="flex items-center gap-1 text-xs text-text-secondary hover:text-text-primary transition-colors">
              Ver todo<span className="sr-only"> de {activeTabData.label}</span>
              <HugeiconsIcon icon={ArrowRight01Icon} size={12} />
            </Link>
          </div>
        )}
      </div>

      {!editMode && (
        <div role="tabpanel" id={panelId} aria-labelledby={`${uid}-tab-${activeTabData.id}`} className="crm-table-scroll">
          {/* Sin filas no hay columnas que proteger: el ancho mínimo solo sacaba una barra horizontal. */}
          <div className={activeTabData.count(data) > 0 ? "crm-table-min" : undefined}>
            {widgetLoadFailed([activeTabData.dataKey], failedKeys, data as Record<string, unknown>) ? (
              <ErrorState title={`No se pudo cargar ${activeTabData.label.toLowerCase()}`} />
            ) : (
              activeTabData.render(data)
            )}
          </div>
        </div>
      )}
    </div>
  );
}
