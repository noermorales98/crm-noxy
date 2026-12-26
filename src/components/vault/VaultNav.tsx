"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Delete02Icon, User02Icon } from "@hugeicons/core-free-icons";
import { cn } from "@/src/components/ui";
import { plural, type VaultClient } from "@/src/lib/vault-ui";
import DeleteVaultClient from "./DeleteVaultClient";
import { useAddClient } from "./useAddClient";
import { useCanManageClients, useVaultClients } from "./useVaultClients";

export default function VaultNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const canManage = useCanManageClients();
  const { clients, error, retry } = useVaultClients();
  const { openNew, openExisting, dialogs } = useAddClient(onNavigate);
  const [deleting, setDeleting] = useState<VaultClient | null>(null);

  function afterDelete(id: string) {
    if (pathname === `/boveda/${id}`) {
      onNavigate?.();
      router.push("/boveda");
    }
  }

  return (
    <div data-vault className="flex h-full flex-col">
      {canManage && (
        <div className="flex shrink-0 flex-col pb-2">
          <button
            type="button"
            onClick={openNew}
            className="relative isolate flex min-h-11 w-full items-center gap-2 px-3 text-sm font-medium text-text-primary outline-none before:absolute before:inset-x-0 before:inset-y-1 before:-z-10 before:rounded-control before:border before:border-control before:bg-surface-elevated hover:before:bg-nav-hover focus-visible:before:ring-2 focus-visible:before:ring-focus"
          >
            <HugeiconsIcon icon={Add01Icon} size={16} aria-hidden="true" />
            Nuevo cliente
          </button>
          <button
            type="button"
            onClick={openExisting}
            className="flex min-h-11 w-full items-center gap-2 rounded-control px-3 text-sm font-medium text-text-secondary-strong outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus"
          >
            Agregar existente
          </button>
        </div>
      )}

      {error ? (
        <div role="alert" className="px-3 py-2 text-sm text-text-secondary-strong">
          <p>{error}</p>
          <button type="button" onClick={retry} className="min-h-11 font-semibold text-text-primary underline underline-offset-2 lg:min-h-8">Reintentar</button>
        </div>
      ) : !clients ? (
        <p role="status" className="px-3 py-2 text-sm text-text-secondary-strong">Cargando clientes…</p>
      ) : clients.length === 0 ? (
        <p className="px-3 py-2 text-sm text-text-secondary-strong">Sin clientes</p>
      ) : (
        <ul className="flex flex-col gap-0.5 pb-2">
          {clients.map((client) => {
            const active = pathname === `/boveda/${client.id}`;
            return (
              <li key={client.id} className="group relative">
                <Link
                  href={`/boveda/${client.id}`}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  title={client.name}
                  className={cn(
                    "flex min-h-11 w-full items-center gap-2.5 rounded-control py-2 pl-3 text-sm text-text-primary transition-colors lg:min-h-10",
                    canManage ? "pr-11" : "pr-3",
                    active ? "bg-nav-active font-medium" : "hover:bg-nav-hover",
                  )}
                >
                  <HugeiconsIcon icon={User02Icon} size={16} aria-hidden="true" className="shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{client.name}</span>
                  {client.entries > 0 && (
                    <span className="shrink-0 rounded-full bg-nav-hover px-1.5 py-0.5 text-xs font-semibold tabular-nums text-text-secondary-strong">
                      <span aria-hidden="true">{client.entries}</span>
                      <span className="sr-only">{plural(client.entries, "acceso", "accesos")}</span>
                    </span>
                  )}
                </Link>
                {canManage && (
                  <button
                    type="button"
                    onClick={() => setDeleting(client)}
                    aria-label={`Eliminar a ${client.name}`}
                    title="Eliminar cliente"
                    className="absolute right-1 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-control text-text-secondary-strong opacity-0 hover:bg-danger-soft hover:text-danger focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                  >
                    <HugeiconsIcon icon={Delete02Icon} size={14} aria-hidden="true" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {dialogs}
      {deleting && <DeleteVaultClient client={deleting} onClose={() => setDeleting(null)} onDone={(result) => { if (result === "delete") afterDelete(deleting.id); }} />}
    </div>
  );
}
