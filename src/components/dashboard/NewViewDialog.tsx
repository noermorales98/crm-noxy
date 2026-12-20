"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { Button, dialogLayerClass, useDialog } from "@/src/components/ui";
import { input } from "@/src/lib/crm-ui";
import { buildCreatePayload, maxViewsMessage } from "@/src/lib/view-menu-actions";
import {
  NAME_MAX_LENGTH,
  canCreateView,
  nameErrorMessage,
  presetName,
  validateViewName,
  type DashboardViewDTO,
  type StartFrom,
  type ViewResult,
} from "@/src/lib/dashboard-views";

const START_OPTIONS: { value: StartFrom; label: string }[] = [
  { value: "mi-dia", label: presetName("mi-dia") },
  { value: "ventas", label: presetName("ventas") },
  { value: "contenido", label: presetName("contenido") },
  { value: "empty", label: "Vacía" },
];

type NewViewDialogProps = {
  open: boolean;
  views: DashboardViewDTO[];
  onClose: () => void;
  onSubmit: (input: { name: string; from: StartFrom }) => Promise<ViewResult | { error: string }>;
};

/** Diálogo para crear una vista: nombre y punto de partida. Los errores del servidor se muestran sin cerrarlo. */
export function NewViewDialog({ open, views, onClose, onSubmit }: NewViewDialogProps) {
  if (!open) return null;
  return <NewViewDialogBody views={views} onClose={onClose} onSubmit={onSubmit} />;
}

function NewViewDialogBody({ views, onClose, onSubmit }: Omit<NewViewDialogProps, "open">) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const errorId = useId();
  const [name, setName] = useState("");
  const [from, setFrom] = useState<StartFrom>("mi-dia");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useDialog(dialogRef, true, onClose);

  const atLimit = !canCreateView(views.length);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const checked = validateViewName(name, views);
    if (!checked.ok) {
      setError(nameErrorMessage(checked.reason));
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const result = await onSubmit(buildCreatePayload({ name: checked.name, from }));
      if ("error" in result) setError(result.error);
      else onClose();
    } catch {
      setError("No se pudo crear la vista. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`${dialogLayerClass} flex items-center justify-center p-4`}>
      <div className="absolute inset-0 bg-brand-obsidian/10" onClick={onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex max-h-full w-full max-w-md flex-col gap-4 overflow-y-auto rounded-surface border border-line bg-surface-elevated p-5 shadow-overlay"
      >
        <h2 id={titleId} className="text-base font-semibold text-text-primary">
          Nueva vista
        </h2>
        {atLimit ? (
          <>
            <p role="status" className="text-sm text-text-secondary-strong">
              {maxViewsMessage()}
            </p>
            <div className="flex justify-end">
              <Button variant="secondary" onClick={onClose}>
                Cerrar
              </Button>
            </div>
          </>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${titleId}-name`} className="text-sm font-medium text-text-primary">
                Nombre
              </label>
              <input
                id={`${titleId}-name`}
                value={name}
                maxLength={NAME_MAX_LENGTH}
                onChange={(event) => setName(event.target.value)}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                autoComplete="off"
                className={input}
              />
              <p className="text-right text-xs text-text-secondary">
                {name.length}/{NAME_MAX_LENGTH}
              </p>
            </div>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium text-text-primary">Punto de partida</legend>
              <div className="grid grid-cols-2 gap-2">
                {START_OPTIONS.map((option) => (
                  <label
                    key={option.value}
                    className="crm-press flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-line px-3 text-sm text-text-secondary-strong has-[:checked]:border-line has-[:checked]:bg-nav-active has-[:checked]:font-semibold has-[:checked]:text-[var(--nav-active-ink)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus"
                  >
                    <input
                      type="radio"
                      name={`${titleId}-from`}
                      value={option.value}
                      checked={from === option.value}
                      onChange={() => setFrom(option.value)}
                      className="size-4 accent-action-primary"
                    />
                    <span className="whitespace-nowrap">{option.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <p id={errorId} role="alert" className="min-h-5 text-sm text-danger">
              {error}
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={onClose}>
                Cancelar
              </Button>
              <Button type="submit" loading={busy}>
                Crear vista
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
