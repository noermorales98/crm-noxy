"use client";

import { useId, useMemo, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { KbDialog } from "@/src/components/kb/KbDialog";
import { getHugeIconComponent, searchHugeIcons } from "@/src/lib/kb-icons";

export function KbInlineIconDialog({ onInsert, onClose }: { onInsert: (name: string) => void; onClose: () => void }) {
  const id = useId();
  const [query, setQuery] = useState("");
  const names = useMemo(() => searchHugeIcons(query, 72, 0), [query]);
  return (
    <KbDialog open onClose={onClose} title="Insertar un icono" className="sm:max-w-md">
      <label htmlFor={id} className="mb-1 block text-sm font-medium">Buscar (en inglés: «mail», «user», «star»)</label>
      <input id={id} value={query} onChange={(event) => setQuery(event.target.value)} className="crm-input mb-3 w-full" />
      {names.length === 0 ? (
        <p className="py-6 text-center text-sm text-text-secondary">No hay iconos con ese nombre.</p>
      ) : (
        <div className="grid grid-cols-6 gap-1 sm:grid-cols-8">
          {names.map((name) => {
            const icon = getHugeIconComponent(name);
            if (!icon) return null;
            return (
              <button
                key={name}
                type="button"
                title={name}
                aria-label={name}
                onClick={() => {
                  onClose();
                  onInsert(name);
                }}
                className="flex h-11 lg:h-10 items-center justify-center rounded-control text-text-primary outline-none hover:bg-nav-hover focus-visible:ring-2 focus-visible:ring-focus"
              >
                <HugeiconsIcon icon={icon as never} size={19} />
              </button>
            );
          })}
        </div>
      )}
    </KbDialog>
  );
}
