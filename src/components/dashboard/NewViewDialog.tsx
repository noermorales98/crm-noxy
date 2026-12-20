"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Button, dialogLayerClass, useDialog } from "@/src/components/ui";
import { input } from "@/src/lib/crm-ui";
import { buildCreatePayload, copyName, maxViewsMessage } from "@/src/lib/view-menu-actions";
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

type StartChoice = StartFrom | "copy";

const START_OPTIONS: { value: StartChoice; label: string; hint: string }[] = [
  { value: "mi-dia", label: presetName("mi-dia"), hint: "Tareas, citas, seguimientos y cobros" },
  { value: "ventas", label: presetName("ventas"), hint: "Pipeline, cobros y cierres" },
  { value: "contenido", label: presetName("contenido"), hint: "Piezas de hoy, semana y edición" },
  { value: "empty", label: "Vacía", hint: "Sin widgets; agregas los que quieras" },
];

/** La quinta opción (F10): copia de la vista que se está viendo. Solo existe si hay una vista activa. */
function copyOption(active: DashboardViewDTO) {
  return { value: "copy" as const, label: "Copia de la vista actual", hint: `Los mismos widgets y pestañas de «${active.name}»` };
}

type NewViewDialogProps = {
  open: boolean;
  views: DashboardViewDTO[];
  /** Vista que se está viendo: es la que ofrece copiar la opción «Copia de la vista actual». */
  active?: DashboardViewDTO;
  onClose: () => void;
  onSubmit: (input: { name: string; from: StartFrom }) => Promise<ViewResult | { error: string }>;
};

/** Diálogo para crear una vista: nombre y punto de partida. Los errores del servidor se muestran sin cerrarlo. */
export function NewViewDialog({ open, views, active, onClose, onSubmit }: NewViewDialogProps) {
  if (!open) return null;
  return <NewViewDialogBody views={views} active={active} onClose={onClose} onSubmit={onSubmit} />;
}

function NewViewDialogBody({ views, active, onClose, onSubmit }: Omit<NewViewDialogProps, "open">) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const errorId = useId();
  const [name, setName] = useState("");
  const [from, setFrom] = useState<StartChoice>("mi-dia");
  // El nombre propuesto («Copia de X») solo se escribe si la persona aún no tecleó el suyo.
  const [nameTouched, setNameTouched] = useState(false);
  const options = active ? [...START_OPTIONS, copyOption(active)] : START_OPTIONS;

  function choose(value: StartChoice) {
    setFrom(value);
    if (!active || nameTouched) return;
    // El nombre propuesto sigue a la opción: «Copia de X» al elegir copia, y se retira si se cambia de opción.
    if (value === "copy") setName(copyName(active.name));
    else if (name === copyName(active.name)) setName("");
  }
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
      const result = await onSubmit(from === "copy" && active ? buildCreatePayload({ name: checked.name, from: "empty", copyOf: active.id }) : buildCreatePayload({ name: checked.name, from: from === "copy" ? "empty" : from }));
      if ("error" in result) setError(result.error);
      else onClose();
    } catch {
      setError("No se pudo crear la vista. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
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
            <div className="flex justify-end max-sm:mt-auto max-sm:mb-4">
              <Button variant="secondary" onClick={onClose}>
                Cerrar
              </Button>
            </div>
          </>
        ) : (
          <form onSubmit={submit} className="flex flex-1 flex-col gap-4" noValidate>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${titleId}-name`} className="text-sm font-medium text-text-primary">
                Nombre
              </label>
              <input
                id={`${titleId}-name`}
                value={name}
                maxLength={NAME_MAX_LENGTH}
                onChange={(event) => {
                  setNameTouched(event.target.value !== "");
                  setName(event.target.value);
                }}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
                autoComplete="off"
                className={`${input} aria-invalid:border-danger!`}
              />
              <div className="flex items-start justify-between gap-3">
                <p id={errorId} role="alert" className="min-h-5 text-sm text-danger">
                  {error}
                </p>
                <p className="shrink-0 text-xs text-text-secondary">
                  {name.length}/{NAME_MAX_LENGTH}
                </p>
              </div>
            </div>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium text-text-primary">Punto de partida</legend>
              <div className="grid grid-cols-2 gap-2">
                {options.map((option) => (
                  <label
                    key={option.value}
                    className="crm-press flex min-h-11 cursor-pointer items-start gap-2 rounded-control py-2 border border-line px-3 text-sm text-text-secondary-strong has-[:checked]:border-line has-[:checked]:bg-nav-active has-[:checked]:font-semibold has-[:checked]:text-[var(--nav-active-ink)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus"
                  >
                    <input
                      type="radio"
                      name={`${titleId}-from`}
                      value={option.value}
                      checked={from === option.value}
                      onChange={() => choose(option.value)}
                      className="mt-0.5 size-4 min-h-0! min-w-0! shrink-0 accent-action-primary"
                    />
                    <span className="flex flex-col">
                      <span className="whitespace-nowrap">{option.label}</span>
                      <span className="text-xs font-normal text-text-secondary">{option.hint}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex justify-end gap-2 max-sm:mt-auto max-sm:mb-4">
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
    </div>,
    document.body,
  );
}
