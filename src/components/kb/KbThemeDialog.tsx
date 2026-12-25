"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import { Tick02Icon } from "@hugeicons/core-free-icons";
import { KbDialog } from "@/src/components/kb/KbDialog";
import { KB_MARKDOWN_THEMES, type KbMarkdownThemeId } from "@/src/lib/kb-markdown-themes";

/** Los colores y la letra de la página. Cada tema se enseña con su propia letra y su propio fondo. */
export function KbThemeDialog({ value, onChange, onClose }: { value: KbMarkdownThemeId; onChange: (theme: KbMarkdownThemeId) => void; onClose: () => void }) {
  return (
    <KbDialog open onClose={onClose} title="Tema de la página" description="Cambia los colores y la letra, también para quien la abre con el enlace.">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {KB_MARKDOWN_THEMES.map((theme) => {
          const selected = theme.id === value;
          return (
            <button
              key={theme.id}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(theme.id)}
              className={`relative flex min-h-16 flex-col items-start justify-center rounded-control border px-3 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-focus ${selected ? "border-action-ink ring-1 ring-action-ink" : "border-line"}`}
              style={{ backgroundColor: theme.bg, color: theme.text, fontFamily: theme.fontFamily }}
            >
              <span className="text-base font-semibold">{theme.label}</span>
              <span className="text-xs" style={{ color: theme.link }}>Texto y enlace</span>
              {selected && <HugeiconsIcon icon={Tick02Icon} size={16} aria-hidden="true" className="absolute right-2 top-2" />}
            </button>
          );
        })}
      </div>
    </KbDialog>
  );
}
