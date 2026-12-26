"use client";

import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Edit01Icon, Delete02Icon, LockPasswordIcon, EyeIcon, ViewOffIcon } from "@hugeicons/core-free-icons";
import { vaultHref } from "@/src/lib/vault-ui";
import CopyButton from "./CopyButton";
import VaultEntryForm from "./VaultEntryForm";
import { useRowEditing } from "./useRowEditing";
import { rowIconButton, unreadableText, type VaultEntry, type VaultFields } from "./constants";

export default function VaultPasswordRow({
  entry,
  onUpdate,
  onDelete,
  onEditing,
}: {
  entry: VaultEntry;
  onUpdate: (id: string, values: Partial<VaultFields>) => Promise<string | null>;
  onDelete: (entry: VaultEntry, name: string) => void;
  onEditing: (editing: boolean) => void;
}) {
  const [show, setShow] = useState(false);
  const { editing, editButton, startEditing, stopEditing } = useRowEditing(onEditing);
  const href = vaultHref(entry.url);

  if (editing) {
    return (
      <li>
        <VaultEntryForm
          kind="credential"
          entry={entry}
          onCancel={stopEditing}
          onSubmit={async (values) => {
            const failure = await onUpdate(entry.id, values);
            if (!failure) {
              setShow(false);
              stopEditing();
            }
            return failure;
          }}
        />
      </li>
    );
  }

  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <span aria-hidden="true" className="mt-1 flex size-9 shrink-0 items-center justify-center rounded-full bg-nav-active text-[var(--nav-active-ink)] max-sm:hidden">
        <HugeiconsIcon icon={LockPasswordIcon} size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-1">
          <h3 className="min-w-0 flex-1 break-words py-2.5 text-sm font-semibold leading-6 text-text-primary lg:py-1.5">{entry.label}</h3>
          <button ref={editButton} type="button" onClick={startEditing} aria-label={`Editar ${entry.label}`} title="Editar" className={rowIconButton}>
            <HugeiconsIcon icon={Edit01Icon} size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(entry, entry.label)}
            aria-label={`Eliminar ${entry.label}`}
            title="Eliminar"
            className={`${rowIconButton} hover:bg-danger-soft! hover:text-danger!`}
          >
            <HugeiconsIcon icon={Delete02Icon} size={16} aria-hidden="true" />
          </button>
        </div>
        {(entry.username || entry.password) && (
          <dl className="flex flex-col gap-1">
            {entry.username && (
              <div className="flex flex-wrap items-center gap-x-2">
                <dt className="w-20 shrink-0 text-xs text-text-secondary">Usuario</dt>
                <dd className="flex min-w-0 max-w-full flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="min-w-0 break-all text-sm text-text-primary">{entry.username}</span>
                  <CopyButton value={entry.username} what="usuario" entryLabel={entry.label} />
                </dd>
              </div>
            )}
            {entry.password && (
              <div className="flex flex-wrap items-center gap-x-2">
                <dt className="w-20 shrink-0 text-xs text-text-secondary">Contraseña</dt>
                <dd className="flex min-w-0 max-w-full flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                  {/* Número fijo de puntos: la longitud real también es una pista. */}
                  <span className="min-w-0 break-all font-mono text-sm text-text-primary">
                    {show ? entry.password : <><span aria-hidden="true">••••••••••</span><span className="sr-only">Oculta</span></>}
                  </span>
                  <span className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setShow((value) => !value)}
                      aria-label={`${show ? "Ocultar" : "Mostrar"} contraseña de ${entry.label}`}
                      title={show ? "Ocultar" : "Mostrar"}
                      className={rowIconButton}
                    >
                      <HugeiconsIcon icon={show ? ViewOffIcon : EyeIcon} size={16} aria-hidden="true" />
                    </button>
                    <CopyButton value={entry.password} what="contraseña" entryLabel={entry.label} />
                  </span>
                </dd>
              </div>
            )}
          </dl>
        )}
        {entry.unreadable && (
          <p className="mt-1 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">
            No se {unreadableText(entry)}. Avisa a quien administra el CRM antes de volver a escribir ahí.
          </p>
        )}
        {entry.url && (href ? (
          <a href={href} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center text-sm text-action-ink underline underline-offset-2 hover:no-underline lg:min-h-8">
            <span className="truncate">{entry.url}</span>
            <span className="sr-only"> (se abre en otra pestaña)</span>
          </a>
        ) : (
          <p className="mt-1 break-all text-sm text-text-secondary">{entry.url}</p>
        ))}
        {entry.notes && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-text-secondary">{entry.notes}</p>}
      </div>
    </li>
  );
}
