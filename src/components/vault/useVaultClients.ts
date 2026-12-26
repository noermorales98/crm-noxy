"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { hasPermission } from "@/src/lib/permissions";
import { announceVaultChange, VAULT_CHANGED, vaultRequest, type VaultClient } from "@/src/lib/vault-ui";

/** Clientes de la Bóveda; se vuelven a pedir cuando cambia algo. Si un refresco falla, se queda la última lista buena. */
export function useVaultClients() {
  const [clients, setClients] = useState<VaultClient[] | null>(null);
  const [error, setError] = useState("");
  const latest = useRef(0);

  const load = useCallback(async () => {
    const turn = ++latest.current;
    const result = await vaultRequest<VaultClient[]>("cargar la lista de clientes", "/api/vault/clients");
    if (turn !== latest.current) return;
    if (result.ok) setClients(result.data);
    setError(result.ok ? "" : result.error);
  }, []);

  useEffect(() => {
    void (async () => { await load(); })();
    const refresh = () => void load();
    window.addEventListener(VAULT_CHANGED, refresh);
    return () => window.removeEventListener(VAULT_CHANGED, refresh);
  }, [load]);

  const retry = useCallback(() => {
    setError("");
    void load();
  }, [load]);

  return { clients, error: clients ? "" : error, retry };
}

/** Tras un cambio: avisa a la barra lateral y tira la copia guardada de la lista, que si no tarda 30 s en ponerse al día. */
export function useVaultChanged() {
  const router = useRouter();
  return useCallback(() => {
    announceVaultChange();
    router.refresh();
  }, [router]);
}

/** Crear, agregar y eliminar clientes toca Suscripciones: pide el permiso de CRM, no solo el de Bóveda. */
export function useCanManageClients(): boolean {
  const { data: session } = useSession();
  return Boolean(session?.user) && hasPermission(session?.role, session?.permissions, "crm");
}
