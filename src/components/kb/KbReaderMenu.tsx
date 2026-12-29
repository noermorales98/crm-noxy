"use client";

import { useLayoutEffect, useRef } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import type { ActionMenuItem } from "@/src/components/ui/ActionMenu";

type Props = { x: number; y: number; header?: string; items: ActionMenuItem[]; onClose: () => void };

/** Menú del clic derecho en la presentación. Se dibuja dentro de ella: a pantalla completa, lo de fuera no se ve. Escape lo atiende la presentación. */
export function KbReaderMenu({ x, y, header, items, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  // Junto al puntero, sin salirse de la pantalla.
  useLayoutEffect(() => {
    const menu = ref.current;
    if (!menu) return;
    menu.style.left = `${Math.max(8, Math.min(x, window.innerWidth - menu.offsetWidth - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(y, window.innerHeight - menu.offsetHeight - 8))}px`;
    menu.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
  }, [x, y]);

  const onKeyDown = (event: React.KeyboardEvent) => {
    const buttons = [...(ref.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const index = buttons.findIndex((button) => button === document.activeElement);
    const to = { ArrowDown: (index + 1) % buttons.length, ArrowUp: (index - 1 + buttons.length) % buttons.length, Home: 0, End: buttons.length - 1 }[event.key];
    if (to === undefined && event.key !== "Tab") return;
    event.preventDefault();
    event.stopPropagation();
    if (to === undefined) onClose();
    else buttons[to]?.focus();
  };

  return (
    <>
      {/* Pulsar fuera solo cierra el menú: no mueve la lectura ni abre nada. */}
      <div
        className="fixed inset-0 z-20"
        onClick={onClose}
        onContextMenu={(event) => {
          event.preventDefault();
          onClose();
        }}
      />
      <div ref={ref} role="menu" aria-label="Acciones de la frase" onKeyDown={onKeyDown} className="crm-floating-menu fixed z-30 w-60 rounded-surface border border-line bg-surface-elevated p-1">
        {header && <div role="presentation" className="truncate px-2.5 pb-1 pt-1.5 text-xs font-medium text-text-secondary-strong">{header}</div>}
        {items.map((item) => (
          <button
            key={item.key}
            type="button"
            role="menuitem"
            onClick={item.onSelect}
            className="flex h-11 min-h-0! w-full min-w-0! items-center gap-2.5 rounded-control px-2.5 text-left text-sm text-text-primary outline-none transition-colors hover:bg-nav-hover focus-visible:bg-nav-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus lg:h-10"
          >
            {item.icon && <HugeiconsIcon icon={item.icon} size={16} className="shrink-0" aria-hidden="true" />}
            <span className="truncate">{item.label}</span>
          </button>
        ))}
      </div>
    </>
  );
}
