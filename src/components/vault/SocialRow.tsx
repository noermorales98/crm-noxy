"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import { Delete02Icon, Edit01Icon } from "@hugeicons/core-free-icons";
import { vaultHref } from "@/src/lib/vault-ui";
import VaultEntryForm from "./VaultEntryForm";
import { useRowEditing } from "./useRowEditing";
import { rowIconButton, SOCIAL_PLATFORMS, type VaultEntry, type VaultFields } from "./constants";

export default function SocialRow({
  entry,
  onUpdate,
  onDelete,
}: {
  entry: VaultEntry;
  onUpdate: (id: string, values: Partial<VaultFields>) => Promise<string | null>;
  onDelete: (entry: VaultEntry, name: string) => void;
}) {
  const { editing, editButton, startEditing, stopEditing } = useRowEditing();
  const platform = SOCIAL_PLATFORMS.find((p) => p.value === entry.label) ?? SOCIAL_PLATFORMS[SOCIAL_PLATFORMS.length - 1];
  const href = vaultHref(entry.url);

  if (editing) {
    return (
      <li>
        <VaultEntryForm
          kind="social"
          entry={entry}
          onCancel={stopEditing}
          onSubmit={async (values) => {
            const failure = await onUpdate(entry.id, values);
            if (!failure) stopEditing();
            return failure;
          }}
        />
      </li>
    );
  }

  return (
    <li className="flex items-center gap-3 px-4 py-2">
      <span aria-hidden="true" className={`shrink-0 ${platform.color}`}>
        <HugeiconsIcon icon={platform.icon} size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-text-secondary">{platform.label}</p>
        {href ? (
          <a href={href} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center text-sm text-action-ink underline underline-offset-2 hover:no-underline lg:min-h-6">
            <span className="truncate">{entry.url}</span>
            <span className="sr-only"> (se abre en otra pestaña)</span>
          </a>
        ) : (
          <p className="break-all text-sm text-text-primary">{entry.url}</p>
        )}
      </div>
      <button ref={editButton} type="button" onClick={startEditing} aria-label={`Editar ${platform.label}`} title="Editar" className={rowIconButton}>
        <HugeiconsIcon icon={Edit01Icon} size={16} aria-hidden="true" />
      </button>
      <button
        type="button"
        onClick={() => onDelete(entry, platform.label)}
        aria-label={`Eliminar ${platform.label}`}
        title="Eliminar"
        className={`${rowIconButton} hover:bg-danger-soft! hover:text-danger!`}
      >
        <HugeiconsIcon icon={Delete02Icon} size={16} aria-hidden="true" />
      </button>
    </li>
  );
}
