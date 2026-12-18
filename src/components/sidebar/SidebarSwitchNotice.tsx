"use client";

// Aviso tras cambiar de marca: cambiar es un clic y recarga todo, así que justo después se ofrece volver.
// Se lee una sola vez al cargar (la marca de la que venías la guarda useOrgSwitch) y se queda hasta cerrarlo.
import { useEffect, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { ORG_SWITCH_FROM_KEY, useOrgSwitch } from "@/src/components/org/useOrgSwitch";

type From = { id: string; name: string };

function readFrom(): From | null {
  try {
    const raw = window.sessionStorage.getItem(ORG_SWITCH_FROM_KEY);
    window.sessionStorage.removeItem(ORG_SWITCH_FROM_KEY);
    const value = raw ? JSON.parse(raw) : null;
    return value && typeof value.id === "string" && typeof value.name === "string" ? value : null;
  } catch {
    return null;
  }
}

export default function SidebarSwitchNotice({ current }: { current: string }) {
  const { busy, error, switchTo } = useOrgSwitch();
  const [from, setFrom] = useState<From | null>(null);

  useEffect(() => {
    // Se lee tras montar (sessionStorage no existe en el servidor) y una sola vez.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFrom(readFrom());
  }, []);

  if (!from) return null;
  return (
    <div role="status" className="mb-2 flex items-start gap-2 rounded-control border border-line bg-surface-elevated py-2 pl-[var(--sb-inset)] pr-1 text-sm">
      <p className="min-w-0 flex-1 leading-snug text-text-primary">
        Ahora estás en <span className="font-semibold">{current}</span>.{" "}
        <button
          type="button"
          disabled={busy}
          onClick={() => void switchTo(from.id, { remember: false })}
          className="font-semibold text-action-ink underline-offset-2 outline-none hover:underline focus-visible:underline disabled:opacity-60"
        >
          {busy ? "Volviendo…" : `Volver a ${from.name}`}
        </button>
        {error && <span role="alert" className="mt-1 block text-xs text-danger">{error}</span>}
      </p>
      <button
        type="button"
        onClick={() => setFrom(null)}
        aria-label="Cerrar aviso"
        className="flex size-11 shrink-0 items-center justify-center rounded-control text-text-secondary-strong outline-none hover:bg-nav-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus lg:size-7 lg:!min-h-7 lg:!min-w-7"
      >
        <HugeiconsIcon icon={Cancel01Icon} size={14} aria-hidden="true" />
      </button>
    </div>
  );
}
