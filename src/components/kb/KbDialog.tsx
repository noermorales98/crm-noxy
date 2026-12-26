"use client";

import { useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { useDialog } from "@/src/components/ui";
import { cn } from "@/src/components/ui/cn";

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /**
   * En escritorio: `center` (ventana), `corner` (junto a los botones de la barra) o `side` (columna derecha entera).
   * En el teléfono siempre es una hoja que sube desde abajo, por encima de la barra de navegación.
   */
  placement?: "center" | "corner" | "side";
  className?: string;
};

const LAYER = {
  center: "sm:items-center sm:justify-center sm:p-4",
  corner: "sm:items-start sm:justify-end sm:px-4 sm:pt-16",
  side: "sm:items-stretch sm:justify-end",
};
const PANEL = {
  center: "max-h-[85dvh] sm:max-w-lg sm:rounded-surface sm:border",
  corner: "max-h-[85dvh] sm:max-h-[calc(100dvh-6rem)] sm:w-96 sm:rounded-surface sm:border",
  side: "h-[92dvh] sm:h-dvh sm:max-w-xl sm:rounded-none sm:border-l",
};

function Panel({ onClose, title, description, children, footer, placement = "center", className }: Omit<Props, "open">) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  // El foco entra, Tab no sale, Escape cierra y el foco vuelve al botón que lo abrió.
  useDialog(ref, true, onClose);
  return createPortal(
    <div data-kb className={cn("fixed inset-0 z-[80] flex items-end", LAYER[placement])}>
      <div className="absolute inset-0 bg-brand-obsidian/35" onClick={onClose} aria-hidden="true" />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          "crm-floating-menu relative flex w-full flex-col overflow-hidden rounded-t-2xl border-line bg-surface-elevated text-text-primary",
          PANEL[placement],
          className,
        )}
      >
        <div className="flex shrink-0 items-start gap-2 border-b border-line py-2 pl-4 pr-2 sm:pl-5">
          <div className="min-w-0 flex-1 py-2">
            <h2 id={titleId} className="text-base font-semibold leading-snug">{title}</h2>
            {description && <p className="mt-0.5 text-sm text-text-secondary">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-text-secondary outline-none hover:bg-nav-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus lg:size-10"
          >
            <HugeiconsIcon icon={Cancel01Icon} size={16} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">{children}</div>
        {footer && (
          <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-line px-4 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] pt-3 sm:px-5">{footer}</div>
        )}
      </div>
    </div>,
    document.body,
  );
}

/** Ventana común de Docs: compartir, historial, tema, mover, renombrar, iconos y PDF. */
export function KbDialog({ open, ...props }: Props) {
  return open ? <Panel {...props} /> : null;
}
