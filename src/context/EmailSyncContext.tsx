"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { isPublicRoute } from "@/src/components/AppShell";
import { hasPermission } from "@/src/lib/permissions";

/** Guarda local para no llamar al servidor al alternar pestañas seguido. El límite real (15 min) lo pone el servidor. */
const MIN_CLIENT_GAP_MS = 60_000;

export type SyncNowResult =
  | { status: "done"; newEmailsFetched: number; errorDetails?: string[] }
  | { status: "skipped"; reason: "recent" | "busy" | "no-imap" }
  | { status: "error"; message: string };

type SyncRequest = { force?: boolean; reset?: boolean; companyId?: string | null };

interface EmailSyncValue {
  isSyncing: boolean;
  lastSyncedAt: Date | null;
  /** La última sincronización (también la automática) falló; se borra con la siguiente que salga bien. */
  syncFailed: boolean;
  /** Sube cuando la lista guardada pudo cambiar: quien la muestre la vuelve a leer. */
  syncGeneration: number;
  /** Botón «Actualizar» (mínimo 2 min en el servidor). */
  syncNow: (request?: Omit<SyncRequest, "force">) => Promise<SyncNowResult>;
}

const EmailSyncContext = createContext<EmailSyncValue | null>(null);

/** Vive en el layout raíz: se monta una vez por carga y no se repite al cambiar de página. */
export function EmailSyncProvider({ children }: { children: ReactNode }) {
  const { data: session } = useSession();
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [syncFailed, setSyncFailed] = useState(false);
  const [syncGeneration, setSyncGeneration] = useState(0);

  // `/` es «pública» para el shell, pero con sesión es el panel del CRM.
  const inCrm = pathname === "/" || !isPublicRoute(pathname);
  const userId = session?.user?.id;
  const organizationId = (session as { currentOrganizationId?: string | null } | null)?.currentOrganizationId;
  const sessionKey = userId && organizationId ? `${userId}:${organizationId}` : null;
  // Sin permiso de correo no hay nada que sincronizar: no se llama al servidor al abrir el CRM.
  const role = session?.role;
  const permissions = session?.permissions;
  const canMail = hasPermission(role, permissions, "mail");
  const activeKey = inCrm && canMail ? sessionKey : null;

  const inFlightRef = useRef(false);
  const lastCallRef = useRef(0);
  const openedKeyRef = useRef<string | null>(null);

  const run = useCallback(
    async (request: SyncRequest): Promise<SyncNowResult> => {
      if (inFlightRef.current) return { status: "skipped", reason: "busy" };
      inFlightRef.current = true;
      lastCallRef.current = Date.now();
      setIsSyncing(true);
      try {
        const res = await fetch("/api/sync/emails", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(request),
        });
        const data = await res.json().catch(() => ({}));
        setSyncFailed(!res.ok || Boolean(data.errorDetails?.length));
        if (!res.ok) return { status: "error", message: data.error || "Error al sincronizar." };
        if (data.lastSyncedAt) setLastSyncedAt(new Date(data.lastSyncedAt));
        if (data.skipped) return { status: "skipped", reason: data.reason };

        const newEmailsFetched: number = data.newEmailsFetched ?? 0;
        if (newEmailsFetched > 0 || request.force || request.reset) {
          setSyncGeneration((g) => g + 1);
          router.refresh();
        }
        return { status: "done", newEmailsFetched, errorDetails: data.errorDetails };
      } catch {
        setSyncFailed(true);
        return { status: "error", message: "Error de conexión." };
      } finally {
        inFlightRef.current = false;
        setIsSyncing(false);
      }
    },
    [router]
  );

  const syncNow = useCallback(
    (request: Omit<SyncRequest, "force"> = {}) => run({ ...request, force: true }),
    [run]
  );

  // Una vez al abrir el CRM (y otra si cambia el usuario o la organización). No se espera: la página no se bloquea.
  useEffect(() => {
    if (!activeKey || openedKeyRef.current === activeKey || document.visibilityState !== "visible") return;
    openedKeyRef.current = activeKey;
    void run({});
  }, [activeKey, run]);

  // Al volver a la pestaña.
  useEffect(() => {
    if (!activeKey) return;
    const onVisibility = () => {
      if (document.visibilityState !== "visible" || Date.now() - lastCallRef.current < MIN_CLIENT_GAP_MS) return;
      openedKeyRef.current = activeKey;
      void run({});
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [activeKey, run]);

  const value = useMemo(
    () => ({ isSyncing, lastSyncedAt, syncFailed, syncGeneration, syncNow }),
    [isSyncing, lastSyncedAt, syncFailed, syncGeneration, syncNow]
  );

  return <EmailSyncContext.Provider value={value}>{children}</EmailSyncContext.Provider>;
}

export function useEmailSync() {
  const ctx = useContext(EmailSyncContext);
  if (!ctx) throw new Error("useEmailSync must be used within EmailSyncProvider");
  return ctx;
}
