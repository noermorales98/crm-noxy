"use client";

import { useEffect, useId, useRef, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { useKeyboardBox } from "@/src/hooks/useKeyboardBox";
import { useDialog } from "./useDialog";

type DialogProps = {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** Con algo en curso no se cierra: ni Escape, ni la «×», ni el fondo. */
  busy?: boolean;
  /** Dónde empieza el foco. Por defecto, el primer campo; en un borrado, el botón que no hace nada. */
  initialFocus?: RefObject<HTMLElement | null>;
  /** Más ancha en escritorio: un formulario en dos columnas cabe sin desplazarse. */
  wide?: boolean;
};

/**
 * Ventana del CRM. Se pinta en `body`, para que ningún contenedor la tape ni la recorte: centrada en escritorio y hoja
 * inferior en el teléfono. El foco entra, Tab no sale, Escape cierra y el foco vuelve al botón que la abrió.
 */
export function Dialog({ title, onClose, children, footer, busy = false, initialFocus, wide = false }: DialogProps) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const close = () => {
    if (!busy) onClose();
  };
  useDialog(ref, true, close);
  useEffect(() => {
    initialFocus?.current?.focus();
  }, [initialFocus]);
  // Al bloquearse los botones se perdería el foco: pasa a la ventana.
  useEffect(() => {
    if (busy) ref.current?.focus();
  }, [busy]);
  // En el teléfono, la ventana se queda encima del teclado y no detrás.
  const keyboard = useKeyboardBox(true);

  return createPortal(
    <div style={keyboard ? { top: keyboard.top, height: keyboard.height, bottom: "auto" } : undefined} className="fixed inset-0 z-[80] flex items-end sm:items-center sm:justify-center sm:p-4">
      <div className="absolute inset-0 bg-brand-obsidian/35" onClick={close} aria-hidden="true" />
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`crm-floating-menu relative flex max-h-[min(85dvh,100%)] outline-none! w-full flex-col overflow-hidden rounded-t-surface border-line bg-surface-elevated text-text-primary ${wide ? "sm:max-w-xl" : "sm:max-w-md"} sm:rounded-surface sm:border`}
      >
        <div className="flex shrink-0 items-start gap-2 border-b border-line py-2 pl-5 pr-2">
          <h2 id={titleId} className="min-w-0 flex-1 break-words py-2.5 text-base font-semibold leading-snug">{title}</h2>
          <button
            type="button"
            onClick={close}
            disabled={busy}
            aria-label="Cerrar"
            className="flex size-11 lg:size-10 shrink-0 items-center justify-center rounded-control text-text-secondary hover:bg-nav-hover hover:text-text-primary disabled:opacity-40"
          >
            <HugeiconsIcon icon={Cancel01Icon} size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">{children}</div>
        {footer && (
          <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t border-line px-5 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] pt-3">{footer}</div>
        )}
      </div>
    </div>,
    document.body,
  );
}
