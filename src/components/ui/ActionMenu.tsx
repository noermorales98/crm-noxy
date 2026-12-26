"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, MoreHorizontalIcon } from "@hugeicons/core-free-icons";
import { cn } from "./cn";

export type ActionMenuItem = {
  key: string;
  label: string;
  icon?: typeof MoreHorizontalIcon;
  onSelect: () => void;
  /** Acción destructiva: va en rojo y separada del resto. */
  tone?: "danger";
  disabled?: boolean;
};

type ActionMenuProps = {
  /** Nombre accesible del botón, p. ej. «Acciones de la cita». */
  label: string;
  items: ActionMenuItem[];
  /** Pinta el menú sobre toda la página (fuera de la fila), para que ningún contenido vecino lo tape ni lo recorte. */
  portal?: boolean;
  /** Si se da, el botón dice este texto (p. ej. «Acciones») en vez de mostrar solo «⋯». */
  triggerLabel?: string;
  /** Texto fijo sobre las acciones, p. ej. el nombre de la vista a la que afectan. No es una acción. */
  header?: string;
  /** Ancho del menú; por defecto `w-52`. Un nombre largo de acción pide más. */
  menuClassName?: string;
  /** `-1` en listas con una sola parada de Tab. */
  tabIndex?: number;
};

/**
 * Menú de acciones de una fila: un solo botón «⋯» que despliega las acciones. Las destructivas van al final,
 * separadas y en rojo, para no tocarlas por error. Flechas, Inicio/Fin, Esc y clic fuera funcionan como en un menú nativo.
 */
export function ActionMenu({ label, items, portal = false, triggerLabel, header, menuClassName, tabIndex }: ActionMenuProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [upward, setUpward] = useState(false);
  const [pos, setPos] = useState<{ top?: number; bottom?: number; right: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onMove = () => setOpen(false);
    document.addEventListener("mousedown", onDown);
    if (portal) {
      window.addEventListener("resize", onMove);
      window.addEventListener("scroll", onMove, true);
    }
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("resize", onMove);
      window.removeEventListener("scroll", onMove, true);
    };
  }, [open, portal]);

  // Con el disparador cerca del borde izquierdo, el menú anclado por la derecha se saldría de la pantalla: se ancla a 8 px del borde.
  useLayoutEffect(() => {
    if (!open || !portal || !pos) return;
    const menu = menuRef.current;
    if (!menu || menu.getBoundingClientRect().left >= 8) return;
    menu.style.right = "auto";
    menu.style.left = "8px";
  }, [open, portal, pos]);

  // Al abrir, el foco entra en la primera acción disponible.
  useEffect(() => {
    if (open) menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]:not(:disabled)')?.focus();
  }, [open]);

  const toggle = () => {
    if (!open) {
      const rect = rootRef.current?.getBoundingClientRect();
      // Si abajo no cabe el menú (≈ 44 px por acción), se abre hacia arriba.
      const up = rect ? window.innerHeight - rect.bottom < items.length * 44 + 24 : false;
      setUpward(up);
      if (portal && rect) setPos(up ? { bottom: window.innerHeight - rect.top + 4, right: window.innerWidth - rect.right } : { top: rect.bottom + 4, right: window.innerWidth - rect.right });
    }
    setOpen((value) => !value);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const enabled = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])];
    const index = enabled.findIndex((element) => element === document.activeElement);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      enabled[(index + 1) % enabled.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      enabled[(index - 1 + enabled.length) % enabled.length]?.focus();
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      enabled[event.key === "Home" ? 0 : enabled.length - 1]?.focus();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      rootRef.current?.querySelector<HTMLButtonElement>("[data-trigger]")?.focus();
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  };

  /** El foco vuelve al botón antes de actuar: si la acción abre un diálogo, al cerrarlo hay adónde volver. */
  const choose = (item: ActionMenuItem) => {
    setOpen(false);
    rootRef.current?.querySelector<HTMLButtonElement>("[data-trigger]")?.focus({ preventScroll: true });
    item.onSelect();
  };

  const firstDanger = items.findIndex((item) => item.tone === "danger");

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        data-trigger
        tabIndex={tabIndex}
        onClick={toggle}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label}
        title={label}
        className={cn(
          "flex min-h-0! min-w-0! items-center justify-center rounded-full text-text-secondary outline-none transition-colors",
          triggerLabel ? "h-11 gap-1.5 border border-line bg-surface-elevated px-3.5 text-sm font-semibold text-text-primary lg:h-10" : "size-11 lg:size-10",
          "hover:bg-nav-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus",
          open && "bg-nav-hover text-text-primary",
        )}
      >
        {triggerLabel ? (
          <>
            {triggerLabel}
            <HugeiconsIcon icon={ArrowDown01Icon} size={14} aria-hidden="true" />
          </>
        ) : (
          <HugeiconsIcon icon={MoreHorizontalIcon} size={18} />
        )}
      </button>

      {open && (portal ? (pos ? createPortal(
        <div
          ref={menuRef}
          role="menu"
          aria-label={label}
          onKeyDown={onKeyDown}
          className={cn(
            "crm-floating-menu rounded-surface border border-line bg-surface-elevated p-1",
            menuClassName ?? "w-52",
            portal ? "fixed z-[100]" : cn("absolute right-0 z-30", upward ? "bottom-full mb-1" : "top-full mt-1"),
          )}
          style={portal && pos ? pos : undefined}
        >
          {header && (
            <div role="presentation" className="truncate px-2.5 pb-1 pt-1.5 text-xs font-medium text-text-secondary-strong">
              {header}
            </div>
          )}
          {items.map((item, index) => (
            <div key={item.key}>
              {index === firstDanger && index > 0 && <div role="separator" className="my-1 border-t border-line" />}
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => choose(item)}
                className={cn(
                  "flex h-11 min-h-0! w-full min-w-0! items-center gap-2.5 rounded-control px-2.5 text-left text-sm outline-none transition-colors disabled:opacity-40 lg:h-10",
                  item.tone === "danger"
                    ? "text-danger hover:bg-danger-soft focus-visible:bg-danger-soft"
                    : "text-text-primary hover:bg-nav-hover focus-visible:bg-nav-hover",
                )}
              >
                {item.icon && <HugeiconsIcon icon={item.icon} size={16} className="shrink-0" />}
                <span className="truncate">{item.label}</span>
              </button>
            </div>
          ))}
        </div>
, document.body) : null) : (
        <div
          ref={menuRef}
          role="menu"
          aria-label={label}
          onKeyDown={onKeyDown}
          className={cn(
            "crm-floating-menu rounded-surface border border-line bg-surface-elevated p-1",
            menuClassName ?? "w-52",
            portal ? "fixed z-[100]" : cn("absolute right-0 z-30", upward ? "bottom-full mb-1" : "top-full mt-1"),
          )}
          style={portal && pos ? pos : undefined}
        >
          {header && (
            <div role="presentation" className="truncate px-2.5 pb-1 pt-1.5 text-xs font-medium text-text-secondary-strong">
              {header}
            </div>
          )}
          {items.map((item, index) => (
            <div key={item.key}>
              {index === firstDanger && index > 0 && <div role="separator" className="my-1 border-t border-line" />}
              <button
                type="button"
                role="menuitem"
                disabled={item.disabled}
                onClick={() => choose(item)}
                className={cn(
                  "flex h-11 min-h-0! w-full min-w-0! items-center gap-2.5 rounded-control px-2.5 text-left text-sm outline-none transition-colors disabled:opacity-40 lg:h-10",
                  item.tone === "danger"
                    ? "text-danger hover:bg-danger-soft focus-visible:bg-danger-soft"
                    : "text-text-primary hover:bg-nav-hover focus-visible:bg-nav-hover",
                )}
              >
                {item.icon && <HugeiconsIcon icon={item.icon} size={16} className="shrink-0" />}
                <span className="truncate">{item.label}</span>
              </button>
            </div>
          ))}
        </div>
))}
    </div>
  );
}
