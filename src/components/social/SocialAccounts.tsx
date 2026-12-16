"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, ArrowUpRight01Icon, Delete02Icon, RefreshIcon } from "@hugeicons/core-free-icons";
import { ActionMenu, type ActionMenuItem } from "@/src/components/ui";
import { accountNote } from "@/src/lib/social/ui-rules";
import { profileHref, reconnectHref } from "@/src/lib/social/networks";
import { NetworkIcon } from "./NetworkIcon";
import type { SocialAccount } from "./social-api";

type Props = {
  accounts: SocialAccount[];
  clientId: string;
  /** Solo propietarios y administradores pueden desconectar y borrar datos. */
  canDisconnect: boolean;
  onDisconnect: (account: SocialAccount) => void;
};

/** Una fila de cuentas: icono de red, nombre, punto de estado y un menú «⋯» con las acciones. */
export function SocialAccounts({ accounts, clientId, canDisconnect, onDisconnect }: Props) {
  const connectHref = `/api/social/connect/meta?clientId=${encodeURIComponent(clientId)}`; // «Conectar cuenta» nueva: hoy solo Meta
  return (
    <div className="flex min-w-0 items-center gap-2 max-sm:-mx-3 max-sm:flex-nowrap max-sm:overflow-x-auto max-sm:px-3 max-sm:pr-8 max-sm:[mask-image:linear-gradient(to_right,#000_calc(100%-2rem),transparent)] max-sm:[scrollbar-width:none] max-sm:[&::-webkit-scrollbar]:hidden sm:flex-wrap">
      {accounts.map((a) => {
        const note = accountNote(a);
        const ok = a.status === "CONNECTED" && note.label === null;
        const reconnect = note.canReconnect ? reconnectHref(a.network, clientId) : null;
        const profile = note.canOpenProfile ? profileHref(a.network, a.name) : null;
        const items: ActionMenuItem[] = [
          ...(reconnect ? [{ key: "reconnect", label: "Reconectar", icon: RefreshIcon, onSelect: () => window.location.assign(reconnect) }] : []),
          ...(profile ? [{ key: "profile", label: "Abrir perfil", icon: ArrowUpRight01Icon, onSelect: () => window.open(profile, "_blank", "noopener,noreferrer") }] : []),
          ...(canDisconnect ? [{ key: "disconnect", label: "Desconectar y borrar datos", icon: Delete02Icon, tone: "danger" as const, onSelect: () => onDisconnect(a) }] : []),
        ];
        return (
          <div key={a.id} className="flex min-h-11 shrink-0 items-center gap-2 rounded-control border border-line bg-surface-elevated py-0.5 pl-2.5 pr-0.5 lg:min-h-10">
            <NetworkIcon network={a.network} size={24} />
            <span className="max-w-40 truncate text-sm font-medium text-text-primary">{a.name}</span>
            {note.label ? <span className="rounded-full border border-line px-2 py-0.5 text-xs text-text-secondary">{note.label}</span> : null}
            <span
              role="img"
              aria-label={note.label ?? (ok ? "Conectada" : "Hay que reconectar")}
              title={note.label ?? (ok ? "Conectada" : "Hay que reconectar")}
              className={`size-2 shrink-0 rounded-full ${note.label ? "bg-text-secondary" : ok ? "bg-success" : "bg-warning"}`}
            />
            <ActionMenu label={`Opciones de ${a.name}`} items={items} portal />
          </div>
        );
      })}
      <a href={connectHref} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-control lg:min-h-10 border border-dashed border-line px-3 text-sm font-medium text-text-secondary-strong hover:bg-nav-hover">
        <HugeiconsIcon icon={Add01Icon} size={16} aria-hidden="true" />
        Conectar cuenta
      </a>
    </div>
  );
}
