"use client";

// Ventana «Atajos de teclado»: se abre con la tecla «?» (fuera de un campo) o desde el menú de cuenta.
// Lista los atajos del sidebar para que no haya que recordarlos ni descubrirlos por casualidad.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { useDialog } from "@/src/components/ui";

/** Evento con el que el menú de cuenta pide abrir la ventana. */
export const OPEN_SHORTCUTS_EVENT = "noxy:open-shortcuts";

export const SIDEBAR_SHORTCUTS: ReadonlyArray<{ keys: string[]; label: string }> = [
  { keys: ["⌘", "K"], label: "Buscar, crear o avisar desde cualquier pantalla" },
  { keys: ["→"], label: "En el buscador, ver qué se puede hacer con un resultado" },
  { keys: ["⌘", "↵"], label: "En el buscador, abrir en otra pestaña" },
  { keys: ["⌘", "B"], label: "Contraer o expandir la barra lateral" },
  { keys: ["⌘", "J"], label: "Abrir el Asistente" },
  { keys: ["⌥", "1…5"], label: "Abrir cada modo en su primera pantalla (Trabajo, Ventas, Correo, Biblioteca, Contenido)" },
  { keys: ["←", "→"], label: "Con el foco en los modos, moverse entre ellos (Intro abre el modo)" },
  { keys: ["?"], label: "Ver estos atajos" },
];

/** Solo dentro de Correo, sin estar escribiendo. */
export const MAIL_SHORTCUTS: ReadonlyArray<{ keys: string[]; label: string }> = [
  { keys: ["↑", "↓"], label: "Moverse por la lista (Intro abre el correo)" },
  { keys: ["C"], label: "Redactar" },
  { keys: ["R"], label: "Responder el correo abierto" },
  { keys: ["E"], label: "Archivar el correo abierto o señalado" },
  { keys: ["/"], label: "Buscar en la carpeta" },
];

function isEditable(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

export default function ShortcutsDialog() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, open, () => setOpen(false));

  useEffect(() => {
    const onOpen = () => setOpen(true);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "?" || event.metaKey || event.ctrlKey || event.altKey || isEditable(event.target)) return;
      event.preventDefault();
      setOpen(true);
    };
    window.addEventListener(OPEN_SHORTCUTS_EVENT, onOpen);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(OPEN_SHORTCUTS_EVENT, onOpen);
      window.removeEventListener("keydown", onKey);
    };
  }, []);

  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-brand-obsidian/35 sm:items-center sm:p-4" onClick={() => setOpen(false)}>
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-title"
        onClick={(event) => event.stopPropagation()}
        className="crm-menu-enter w-full rounded-t-surface border border-line bg-surface-elevated sm:max-w-md sm:rounded-surface"
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5">
          <h2 id="shortcuts-title" className="text-base font-semibold text-text-primary">Atajos de teclado</h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Cerrar"
            className="-mr-2 -mt-2 flex size-11 shrink-0 items-center justify-center rounded-full text-text-secondary outline-none hover:bg-nav-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus lg:size-9"
          >
            <HugeiconsIcon icon={Cancel01Icon} size={16} aria-hidden="true" />
          </button>
        </div>
        <div className="max-h-[70vh] overflow-y-auto px-5 pb-5 pt-3">
        {[{ title: null, items: SIDEBAR_SHORTCUTS }, { title: "En Correo", items: MAIL_SHORTCUTS }].map((group) => (
        <section key={group.title ?? "general"}>
        {group.title && <h3 className="pt-4 text-sm font-semibold text-text-primary">{group.title}</h3>}
        <dl>
          {group.items.map((shortcut) => (
            <div key={shortcut.label} className="flex items-center justify-between gap-4 border-b border-line py-2.5 last:border-b-0">
              <dt className="text-sm text-text-primary">{shortcut.label}</dt>
              <dd className="flex shrink-0 gap-1">
                {shortcut.keys.map((key) => (
                  <kbd key={key} className="min-w-6 rounded border border-line px-1.5 text-center font-sans text-xs text-text-secondary">
                    {key}
                  </kbd>
                ))}
              </dd>
            </div>
          ))}
        </dl>
        </section>
        ))}
        </div>
      </div>
    </div>,
    document.body,
  );
}
