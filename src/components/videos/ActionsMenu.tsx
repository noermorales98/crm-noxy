"use client";

import { useEffect, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon } from "@hugeicons/core-free-icons";

type Icon = Parameters<typeof HugeiconsIcon>[0]["icon"];
export type ActionSection = { title: string; items: { key: string; label: string; hint?: string; icon: Icon; onSelect: () => void; disabled?: boolean }[] };

/** Un solo botón «Acciones» que despliega las acciones de la pantalla agrupadas por apartado. Flechas, Esc y clic fuera. */
export function ActionsMenu({ sections, label = "Acciones" }: { sections: ActionSection[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setOpen(false); root.current?.querySelector<HTMLButtonElement>("button")?.focus(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      const items = [...(menu.current?.querySelectorAll<HTMLButtonElement>("[role=menuitem]:not(:disabled)") ?? [])];
      const i = items.indexOf(document.activeElement as HTMLButtonElement);
      items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    menu.current?.querySelector<HTMLButtonElement>("[role=menuitem]:not(:disabled)")?.focus();
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button type="button" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}
        className="crm-press inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-action-primary px-4 text-sm font-semibold text-action-primary-foreground hover:bg-action-secondary lg:min-h-9">
        {label}<HugeiconsIcon icon={ArrowDown01Icon} size={14} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div ref={menu} role="menu" aria-label={label} className="absolute right-0 top-full z-50 mt-1.5 w-72 overflow-hidden rounded-surface border border-line bg-surface-elevated py-1.5 shadow-[0_8px_8px_rgba(11,11,24,0.10)]">
          {sections.map((section, si) => (
            <div key={section.title} role="group" aria-label={section.title} className={si ? "mt-1 border-t border-line pt-1" : ""}>
              <p className="px-3.5 pb-1 pt-1.5 text-xs font-semibold text-text-secondary">{section.title}</p>
              {section.items.map(item => (
                <button key={item.key} type="button" role="menuitem" disabled={item.disabled}
                  onClick={() => { setOpen(false); item.onSelect(); }}
                  className="flex w-full items-start gap-3 px-3.5 py-2 text-left outline-none hover:bg-nav-hover focus-visible:bg-nav-hover disabled:opacity-40">
                  <HugeiconsIcon icon={item.icon} size={17} className="mt-0.5 shrink-0 text-text-secondary-strong" />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-text-primary">{item.label}</span>
                    {item.hint && <span className="block text-xs text-text-secondary">{item.hint}</span>}
                  </span>
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
