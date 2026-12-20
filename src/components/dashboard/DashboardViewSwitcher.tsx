"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Delete02Icon, Edit01Icon, RefreshIcon } from "@hugeicons/core-free-icons";
import { ActionMenu, Button, cn, dialogLayerClass, useDialog, type ActionMenuItem } from "@/src/components/ui";
import { buttonClass } from "@/src/components/ui/button-class";
import { input } from "@/src/lib/crm-ui";
import {
  NAME_MAX_LENGTH,
  nameErrorMessage,
  pickActiveView,
  validateViewName,
  type DashboardViewDTO,
  type StartFrom,
  type ViewResult,
} from "@/src/lib/dashboard-views";
import { viewKey } from "@/src/lib/dashboard-views-state";
import { deleteViewMessage } from "@/src/lib/dashboard-view-delete";
import { stepView } from "@/src/lib/dashboard-view-keys";
import { WIDGET_MAP } from "@/src/lib/dashboardWidgets";
import { viewMenuActions } from "@/src/lib/view-menu-actions";
import { NewViewDialog } from "./NewViewDialog";

type MutationResult = Promise<ViewResult | { error: string }>;

type DashboardViewSwitcherProps = {
  views: DashboardViewDTO[];
  activeId: string;
  onSelect: (id: string) => void;
  onCreate: (input: { name: string; from: StartFrom }) => MutationResult;
  onRename: (id: string, name: string) => MutationResult;
  onRestore: (id: string) => MutationResult;
  onDelete: (id: string) => MutationResult;
};

type Pending = { kind: "rename" | "restore" | "delete"; view: DashboardViewDTO } | null;

/** Selector de vistas de Inicio: una fila que se desliza dentro de sí misma, «Nueva vista» y el menú «⋯» de la vista activa. */
export function DashboardViewSwitcher({ views, activeId, onSelect, onCreate, onRename, onRestore, onDelete }: DashboardViewSwitcherProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const newButtonRef = useRef<HTMLButtonElement>(null);
  const [creating, setCreating] = useState(false);
  const [confirm, setConfirm] = useState<Pending>(null);

  const active = pickActiveView(views, activeId);

  // En móvil la vista elegida se acerca al centro para que no quede fuera de la fila.
  useEffect(() => {
    const row = rowRef.current;
    const selected = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !selected || row.scrollWidth <= row.clientWidth) return;
    row.scrollTo({ left: selected.offsetLeft - (row.clientWidth - selected.offsetWidth) / 2, behavior: "smooth" });
  }, [activeId]);

  // «[» y «]» pasan a la vista anterior y a la siguiente (F33). No se meten con quien escribe, con un atajo del sistema ni con un diálogo abierto.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.repeat || e.isComposing || e.metaKey) return;
      // En teclados españoles, alemanes o franceses «[» y «]» salen con AltGr u Option: `e.key` ya viene resuelto.
      // Se descarta Ctrl solo (atajos del navegador), no Ctrl+Alt de AltGr.
      if (e.ctrlKey && !e.getModifierState("AltGraph")) return;
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return;
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      const next = stepView(views.map((v) => v.id), active.id, e.key);
      if (!next) return;
      e.preventDefault();
      onSelect(next);
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [views, active.id, onSelect]);

  // El menú se cierra al elegir una acción: al terminar el diálogo, el foco vuelve a su botón «⋯».
  function closePending() {
    setConfirm(null);
    setTimeout(() => menuRef.current?.querySelector<HTMLButtonElement>("[data-trigger]")?.focus(), 0);
  }

  const items: ActionMenuItem[] = viewMenuActions(active, views.length).map((action) => {
    if (action === "rename") return { key: "rename", label: "Renombrar", icon: Edit01Icon, onSelect: () => setConfirm({ kind: "rename", view: active }) };
    if (action === "restore") {
      return { key: "restore", label: "Restaurar diseño inicial", icon: RefreshIcon, onSelect: () => setConfirm({ kind: "restore", view: active }) };
    }
    return { key: "delete", label: "Borrar", icon: Delete02Icon, tone: "danger", onSelect: () => setConfirm({ kind: "delete", view: active }) };
  });

  return (
    <div className="flex w-full flex-wrap items-center gap-2 sm:flex-nowrap">
      <div
        ref={rowRef}
        role="group"
        aria-label="Vistas de Inicio"
        title="Cambiar de vista: [ anterior · ] siguiente"
        aria-keyshortcuts="[ ]"
        className="flex w-full min-w-0 flex-nowrap items-center gap-1.5 sm:w-auto sm:flex-1 overflow-x-auto pr-8 [-ms-overflow-style:none] [mask-image:linear-gradient(to_right,#000_calc(100%-2rem),transparent)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {views.map((view) => {
          const selected = view.id === active.id;
          return (
            <div key={viewKey(view)} className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => onSelect(view.id)}
                className={cn(
                  "crm-press min-h-11 shrink-0 whitespace-nowrap rounded-full border px-3.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-focus lg:min-h-9",
                  selected
                    ? "border-[var(--nav-active-ink)] bg-nav-active font-semibold text-[var(--nav-active-ink)] ring-1 ring-inset ring-[var(--nav-active-ink)]"
                    : "border-line bg-surface-elevated font-medium text-text-secondary-strong hover:bg-nav-hover hover:text-text-primary",
                )}
              >
                {view.name}
              </button>
              {selected && (
                <div ref={menuRef} className="shrink-0">
                  <ActionMenu label={`Acciones de la vista «${active.name}»`} header={`Vista «${active.name}»`} menuClassName="w-60" items={items} portal />
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <button
          ref={newButtonRef}
          type="button"
          aria-label="Nueva vista"
          title="Nueva vista"
          onClick={() => setCreating(true)}
          className={buttonClass({ variant: "secondary", size: "sm", className: "whitespace-nowrap max-sm:w-11 max-sm:px-0" })}
        >
          <HugeiconsIcon icon={Add01Icon} size={16} aria-hidden="true" />
          <span className="max-sm:sr-only">Nueva vista</span>
        </button>
      </div>
      <p role="status" className="sr-only">
        Vista activa: {active.name}
      </p>

      <NewViewDialog open={creating} views={views} active={active} onClose={() => setCreating(false)} onSubmit={onCreate} />
      {confirm?.kind === "rename" && (
        <RenameDialog view={confirm.view} views={views} onClose={closePending} onSubmit={(name) => onRename(confirm.view.id, name)} />
      )}
      {confirm?.kind === "restore" && (
        <ConfirmDialog
          title={`¿Restaurar «${confirm.view.name}»?`}
          message="Se perderán los cambios de esta vista y volverá a su diseño inicial."
          confirmLabel="Restaurar"
          onClose={closePending}
          onConfirm={() => onRestore(confirm.view.id)}
        />
      )}
      {confirm?.kind === "delete" && (
        <ConfirmDialog
          title={`¿Borrar la vista «${confirm.view.name}»?`}
          message={deleteViewMessage(confirm.view, (id) => (WIDGET_MAP[id]?.label ?? id).replace(/ \(cifra\)$/, ""))}
          confirmLabel="Borrar"
          danger
          onClose={closePending}
          onConfirm={() => onDelete(confirm.view.id)}
        />
      )}
    </div>
  );
}

function DialogShell({ titleId, dialogRef, children }: { titleId: string; dialogRef: React.RefObject<HTMLDivElement | null>; children: React.ReactNode }) {
  return createPortal(
    <div className={`${dialogLayerClass} flex items-center justify-center p-4`}>
      <div className="absolute inset-0 bg-brand-obsidian/10" />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex max-h-full w-full max-w-sm flex-col gap-4 overflow-y-auto rounded-surface border border-line bg-surface-elevated p-5 shadow-overlay"
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

function RenameDialog({
  view,
  views,
  onClose,
  onSubmit,
}: {
  view: DashboardViewDTO;
  views: DashboardViewDTO[];
  onClose: () => void;
  onSubmit: (name: string) => MutationResult;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const errorId = useId();
  const [name, setName] = useState(view.name);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useDialog(dialogRef, true, onClose);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const checked = validateViewName(name, views, view.id);
    if (!checked.ok) {
      setError(nameErrorMessage(checked.reason));
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const result = await onSubmit(checked.name);
      if ("error" in result) setError(result.error);
      else onClose();
    } catch {
      setError("No se pudo renombrar la vista. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogShell titleId={titleId} dialogRef={dialogRef}>
      <h2 id={titleId} className="text-base font-semibold text-text-primary">
        Renombrar vista
      </h2>
      <form onSubmit={submit} className="flex flex-1 flex-col gap-4" noValidate>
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
        <div className="flex justify-end gap-2 max-sm:mt-auto max-sm:mb-4">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={busy}>
            Guardar
          </Button>
        </div>
      </form>
    </DialogShell>
  );
}

function ConfirmDialog({
  title,
  message,
  confirmLabel,
  danger = false,
  onClose,
  onConfirm,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  danger?: boolean;
  onClose: () => void;
  onConfirm: () => MutationResult;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useDialog(dialogRef, true, onClose);

  async function confirm() {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const result = await onConfirm();
      if ("error" in result) setError(result.error);
      else onClose();
    } catch {
      setError("No se pudo completar la acción. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogShell titleId={titleId} dialogRef={dialogRef}>
      <h2 id={titleId} className="text-base font-semibold text-text-primary">
        {title}
      </h2>
      <p className="text-sm text-text-secondary-strong">{message}</p>
      <p role="alert" className="min-h-5 text-sm text-danger">
        {error}
      </p>
      <div className="flex justify-end gap-2 max-sm:mt-auto max-sm:mb-4">
        <Button variant="secondary" onClick={onClose}>
          Cancelar
        </Button>
        {danger ? (
          <button
            type="button"
            onClick={confirm}
            disabled={busy}
            aria-busy={busy || undefined}
            className="crm-press inline-flex min-h-11 items-center justify-center rounded-control bg-danger px-4 py-2 text-sm font-semibold text-white transition-colors duration-200 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-10"
          >
            {confirmLabel}
          </button>
        ) : (
          <Button onClick={confirm} loading={busy}>
            {confirmLabel}
          </Button>
        )}
      </div>
    </DialogShell>
  );
}
