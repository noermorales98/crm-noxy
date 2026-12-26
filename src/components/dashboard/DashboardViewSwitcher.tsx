"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/src/components/ui";
import { pickActiveView, type DashboardViewDTO } from "@/src/lib/dashboard-views";
import { viewKey } from "@/src/lib/dashboard-views-state";
import { stepView } from "@/src/lib/dashboard-view-keys";

type DashboardViewSwitcherProps = {
  views: DashboardViewDTO[];
  activeId: string;
  onSelect: (id: string) => void;
};

/** Selector de vistas de Inicio: una fila que se desliza dentro de sí misma. «Nueva vista» y las acciones de la vista viven en «Personalizar» (`ViewActionsMenu`). */
export function DashboardViewSwitcher({ views, activeId, onSelect }: DashboardViewSwitcherProps) {
  const rowRef = useRef<HTMLDivElement>(null);

  const active = pickActiveView(views, activeId);

  // En móvil la vista elegida se acerca al centro para que no quede fuera de la fila.
  useEffect(() => {
    const row = rowRef.current;
    const selected = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !selected || row.scrollWidth <= row.clientWidth) return;
    row.scrollTo({ left: selected.offsetLeft - (row.clientWidth - selected.offsetWidth) / 2, behavior: "smooth" });
  }, [activeId]);

  // «[» y «]» pasan a la vista anterior y a la siguiente (F33). No se meten con quien escribe, con un atajo del sistema ni con un diálogo abierto.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.repeat || e.isComposing || e.metaKey) return;
      // En teclados españoles, alemanes o franceses «[» y «]» salen con AltGr u Option: `e.key` ya viene resuelto.
      // Se descarta Ctrl solo (atajos del navegador), no Ctrl+Alt de AltGr.
      if (e.ctrlKey && !e.getModifierState("AltGraph")) return;
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const next = stepView(views.map((v) => v.id), active.id, e.key);
      if (!next) return;
      e.preventDefault();
      onSelect(next);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [views, active.id, onSelect]);

  return (
    <div className="flex w-full flex-wrap items-center gap-2 sm:flex-nowrap">
      <div
        ref={rowRef}
        role="group"
        aria-label="Vistas de Inicio"
        title="Cambiar de vista: [ anterior · ] siguiente"
        aria-keyshortcuts="[ ]"
        className="flex w-full min-w-0 flex-nowrap items-center gap-1.5 sm:w-auto sm:flex-1 overflow-x-auto pr-8 [-ms-overflow-style:none] [mask-image:linear-gradient(to_right,#000_calc(100%-2rem),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {views.map((view) => {
          const selected = view.id === active.id;
          return (
            <div key={viewKey(view)} className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onSelect(view.id)}
                className={cn(
                  "crm-press min-h-11 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-focus lg:min-h-10",
                  selected
                    ? "border-transparent bg-nav-active font-semibold text-[var(--nav-active-ink)]"
                    : "border-line bg-surface-elevated font-medium text-text-secondary-strong hover:bg-nav-hover hover:text-text-primary",
                )}
              >
                {view.name}
              </button>
            </div>
          );
        })}
      </div>
      <p role="status" className="sr-only">
        Vista activa: {active.name}
      </p>

    </div>
  );
}
