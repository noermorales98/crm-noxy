"use client";

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Cancel01Icon } from "@hugeicons/core-free-icons";
import { useDialog } from "@/src/components/ui";
import { ShortLabel } from "@/src/components/ui/ShortLabel";

const primary =
  "crm-press inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-action-primary px-4 text-sm font-semibold text-action-primary-foreground hover:bg-action-secondary disabled:opacity-50 lg:min-h-10";

/**
 * Alta de un cliente (sub-cuenta) desde el panel: te hace OWNER, la deja con su pipeline y plantillas, y refresca la lista.
 * El botón del encabezado abre un diálogo propio (hoja desde abajo en el móvil) en lugar de un formulario metido en el encabezado.
 */
export default function AgencyNewClient() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const close = () => {
    if (busy) return;
    setOpen(false);
    setError(null);
  };
  useDialog(dialogRef, open, close);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/organizations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "No se pudo crear el cliente");
      setName("");
      setOpen(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={primary}>
        <HugeiconsIcon icon={Add01Icon} size={16} aria-hidden="true" />
        <ShortLabel verb="Nuevo" noun="cliente" />
      </button>

      {/* Portal al body: el encabezado está dentro de un contenedor animado (transform) que rompería el «fixed». */}
      {open && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-brand-obsidian/35 sm:items-center sm:p-4" onClick={close}>
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-client-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-surface border border-line bg-surface-elevated sm:max-w-md sm:rounded-surface"
          >
            <form onSubmit={submit}>
              <div className="flex items-start justify-between gap-3 px-5 pt-5">
                <div className="min-w-0">
                  <h2 id="new-client-title" className="text-base font-semibold text-text-primary">Nuevo cliente</h2>
                  <p className="mt-1 text-sm text-text-secondary">Una sub-cuenta con su propio pipeline, contactos y formularios. Tendrás acceso total a ella.</p>
                </div>
                <button type="button" onClick={close} aria-label="Cerrar" className="-mr-2 -mt-2 flex size-11 shrink-0 items-center justify-center rounded-full text-text-secondary hover:bg-nav-hover hover:text-text-primary lg:size-9">
                  <HugeiconsIcon icon={Cancel01Icon} size={16} aria-hidden="true" />
                </button>
              </div>
              <div className="px-5 pt-4">
                <label htmlFor="new-client-name" className="text-xs font-semibold text-text-secondary">Nombre del cliente</label>
                <input
                  id="new-client-name"
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Clínica Dental Sonrisa"
                  maxLength={120}
                  autoComplete="off"
                  className="mt-1 min-h-11 w-full rounded-control border border-line bg-surface-elevated px-3 text-base text-text-primary outline-none placeholder:text-text-placeholder focus-visible:border-focus focus-visible:ring-2 focus-visible:ring-focus/15 sm:text-sm"
                />
                {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
              </div>
              <div className="mt-5 flex gap-2 border-t border-line px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:justify-end">
                <button type="button" onClick={close} className="min-h-11 flex-1 rounded-control px-4 text-sm font-medium text-text-secondary-strong hover:bg-nav-hover sm:flex-none lg:min-h-10">
                  Cancelar
                </button>
                <button type="submit" disabled={busy || !name.trim()} className={`${primary} flex-1 sm:flex-none`}>
                  {busy ? "Creando…" : "Crear cliente"}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
