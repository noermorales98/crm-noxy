"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Chip } from "@/src/components/ui";
import { api } from "./social-api";
import { NETWORK_LABEL } from "@/src/lib/social/ui-rules";
import { reconnectHref } from "@/src/lib/social/networks";

type Account = { id: string; network: string; name: string; status: string; text: string };

/**
 * Cuentas de la marca que no se están midiendo bien (permiso faltante, acceso vencido, error…).
 * Las publicaciones medidas ya están en la pestaña «Publicaciones»: aquí solo queda el aviso de estado.
 */
export function SocialAccountStatus({ clientId, refreshKey = 0 }: { clientId: string; refreshKey?: number }) {
  const [res, setRes] = useState<{ key: string; accounts: Account[] } | null>(null);
  const key = `${clientId}|${refreshKey}`;
  useEffect(() => {
    if (!clientId) return;
    let off = false;
    void api<{ accounts: Account[] }>(`/api/social/metrics/ranking?clientId=${encodeURIComponent(clientId)}&orden=views`).then((r) => {
      if (!off) setRes({ key, accounts: r.ok && Array.isArray(r.data.accounts) ? r.data.accounts : [] });
    });
    return () => { off = true; };
  }, [clientId, key]);

  const attention = res?.key === key ? res.accounts.filter((a) => a.status !== "OK") : [];
  if (attention.length === 0) return null;
  return (
    <section aria-label="Estado de las cuentas" className="mb-4 rounded-surface border border-line bg-surface-sidebar px-4 py-3 sm:px-5">
      <h3 className="text-sm font-semibold text-text-primary">Cuentas que necesitan atención</h3>
      <ul className="mt-1.5 space-y-1 text-sm text-text-secondary">
        {attention.map((a) => {
          const reconnect = a.status !== "PENDING" && a.status !== "ERROR" ? reconnectHref(a.network, clientId) : null;
          return (
            <li key={a.id} className="flex flex-wrap items-center gap-x-2">
              <Chip>{NETWORK_LABEL[a.network] ?? a.network}</Chip><span className="font-medium text-text-primary">{a.name}</span><span>{a.text}</span>
              {reconnect && <a href={reconnect} className="font-semibold text-action-primary underline-offset-2 hover:underline">Reconectar</a>}
              {reconnect && <Link href={`/contenido/social?cliente=${encodeURIComponent(clientId)}`} className="font-semibold text-action-primary underline-offset-2 hover:underline">Ir a Redes sociales</Link>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
