"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, ArrowDown01Icon, Home01Icon, Mail01Icon, Megaphone01Icon } from "@hugeicons/core-free-icons";
import { NAV_ICONS } from "@/src/components/sidebar-parts";
import { requestCreate } from "@/src/hooks/useCreateIntent";
import { createActionsFor, type CreateAction } from "@/src/lib/sidebar-insights";

function iconFor(action: CreateAction) {
  if (action.kind === "correo") return Mail01Icon;
  if (action.kind === "pieza") return Megaphone01Icon;
  if (action.kind === "cotizacion") return NAV_ICONS["/cotizaciones"] ?? Home01Icon;
  if (action.kind === "proyecto") return NAV_ICONS["/projects"] ?? Home01Icon;
  return NAV_ICONS[action.page ?? action.href] ?? Home01Icon;
}

/**
 * «Nuevo» del sidebar: el botón crea lo que toca en la pantalla abierta (o en el modo) y la flecha abre el resto.
 * Abre el diálogo de la pantalla sin recargar; si estás en otra, navega y lo abre al llegar.
 */
export default function SidebarNewButton({ pathname, mode, collapsed, onNavigate }: { pathname: string; mode: string | null; collapsed: boolean; onNavigate?: () => void }) {
  const router = useRouter();
  const { primary, more } = createActionsFor(pathname, mode);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const run = (action: CreateAction) => {
    setOpen(false);
    onNavigate?.();
    if (action.page) requestCreate(action.kind, action.page, (href) => router.push(href));
    else router.push(action.href);
  };

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={() => run(primary)}
        aria-label={primary.label}
        title={primary.label}
        className="crm-press flex size-11 items-center justify-center rounded-full bg-action-primary text-action-primary-foreground outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-focus"
      >
        <HugeiconsIcon icon={Add01Icon} size={18} aria-hidden="true" />
      </button>
    );
  }

  return (
    <div ref={ref} className="relative">
      <div className="flex min-h-11 items-stretch overflow-hidden lg:min-h-8 rounded-[var(--radius-button,var(--radius-control))] bg-action-primary text-action-primary-foreground">
        <button
          type="button"
          onClick={() => run(primary)}
          className="crm-press flex min-w-0 flex-1 items-center justify-center gap-1.5 px-3 text-[13px] font-semibold lg:!min-h-8 outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
        >
          <HugeiconsIcon icon={Add01Icon} size={14} aria-hidden="true" />
          {/* La clave reinicia la animación cuando cambia lo que se crea (al cambiar de pantalla o de modo). */}
          <span key={primary.kind} className="crm-menu-enter truncate">
            {primary.label}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-label="Más cosas para crear"
          title="Más cosas para crear"
          className="flex w-10 shrink-0 items-center justify-center border-l lg:w-8 lg:!min-h-8 lg:!min-w-8 border-action-primary-foreground/20 outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
        >
          <HugeiconsIcon icon={ArrowDown01Icon} size={14} aria-hidden="true" className={`transition-transform duration-200 motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
        </button>
      </div>
      {open && (
        <div role="menu" aria-label="Crear" className="crm-floating-menu crm-menu-enter absolute inset-x-0 top-full z-[80] mt-1.5 origin-top rounded-surface border border-line bg-surface-elevated py-1">
          {more.map((action) => (
            <button
              key={action.kind}
              type="button"
              role="menuitem"
              onClick={() => run(action)}
              className="flex min-h-10 w-full items-center gap-2.5 px-3 text-left text-sm text-text-primary outline-none hover:bg-nav-hover focus-visible:bg-nav-hover"
            >
              <HugeiconsIcon icon={iconFor(action)} size={16} aria-hidden="true" className="shrink-0 text-text-secondary-strong" />
              {action.short}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
