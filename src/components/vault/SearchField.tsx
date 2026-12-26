"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import { Search01Icon } from "@hugeicons/core-free-icons";

/** Campo de buscar o filtrar de la Bóveda. `label` es lo que oye el lector de pantalla. */
export default function SearchField({ value, onChange, label, placeholder }: { value: string; onChange: (value: string) => void; label: string; placeholder: string }) {
  return (
    <label className="flex min-h-11 w-full items-center gap-2 rounded-control border border-line bg-surface-elevated px-3 focus-within:border-text-secondary-strong sm:max-w-sm lg:min-h-10">
      <HugeiconsIcon icon={Search01Icon} size={16} aria-hidden="true" className="shrink-0 text-text-secondary-strong" />
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="min-w-0 flex-1 border-none bg-transparent text-sm text-text-primary outline-none! placeholder:text-text-secondary focus:outline-none!"
      />
    </label>
  );
}
