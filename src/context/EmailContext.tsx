"use client";

import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef,
  ReactNode,
} from "react";
import { useSession } from "next-auth/react";
import { useEmailSync } from "@/src/context/EmailSyncContext";
import { hasPermission } from "@/src/lib/permissions";

type Company = {
  id: string;
  name: string;
  smtpHost: string | null;
  imapHost: string | null;
};

export type EmailFolder = "inbox" | "sent" | "drafts" | "archived" | "spam";

interface EmailContextValue {
  companies: Company[];
  setCompanies: (companies: Company[]) => void;
  selectedCompanyId: string | null;
  setSelectedCompanyId: (id: string | null) => void;
  folder: EmailFolder;
  setFolder: (folder: EmailFolder) => void;
  /** Correos sin leer de Entrada, de todas las cuentas y contados en el servidor (no avisos ni solo lo cargado). */
  unreadCount: number;
  /** Los mismos, por cuenta. */
  unreadByCompany: Record<string, number>;
  refreshUnread: () => void;
  isSyncing: boolean;
  lastSyncedAt: Date | null;
  syncGeneration: number;

  onCompose: () => void;
  setOnCompose: (fn: () => void) => void;
  onSync: (reset?: boolean) => void;
  setOnSync: (fn: (reset?: boolean) => void) => void;
  /** Abre la configuración de una cuenta; con `null`, el alta de una nueva. */
  onOpenConfig: (company: Company | null) => void;
  setOnOpenConfig: (fn: (company: Company | null) => void) => void;
}

const EmailContext = createContext<EmailContextValue | null>(null);

export function EmailProvider({ children }: { children: ReactNode }) {
  const { isSyncing, lastSyncedAt, syncGeneration } = useEmailSync();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [folder, setFolder] = useState<EmailFolder>("inbox");
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadByCompany, setUnreadByCompany] = useState<Record<string, number>>({});
  const [onCompose, setOnComposeRaw] = useState<() => void>(() => () => {});
  const [onSync, setOnSyncRaw] = useState<(reset?: boolean) => void>(() => () => {});
  const [onOpenConfig, setOnOpenConfigRaw] = useState<(company: Company | null) => void>(() => () => {});

  const { data: session } = useSession();
  const canMail = Boolean(session?.user) && hasPermission(session?.role, session?.permissions, "mail");
  const unreadRequest = useRef(0);
  const refreshUnread = useCallback(() => {
    if (!canMail) return;
    const request = ++unreadRequest.current;
    fetch("/api/emails/unread-count")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        // Si falla se conserva el último número; una respuesta tardía no pisa a la más reciente.
        if (request !== unreadRequest.current || typeof data?.count !== "number") return;
        setUnreadCount(data.count);
        setUnreadByCompany(data.byCompany ?? {});
      })
      .catch(() => {});
  }, [canMail]);

  // Al abrir el CRM, tras cada sincronización y al volver a la pestaña.
  useEffect(() => {
    refreshUnread();
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshUnread();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [refreshUnread, syncGeneration]);

  const setOnCompose = (fn: () => void) => setOnComposeRaw(() => fn);
  const setOnSync = (fn: (reset?: boolean) => void) => setOnSyncRaw(() => fn);
  const setOnOpenConfig = (fn: (company: Company | null) => void) => setOnOpenConfigRaw(() => fn);

  return (
    <EmailContext.Provider
      value={{
        companies,
        setCompanies,
        selectedCompanyId,
        setSelectedCompanyId,
        folder,
        setFolder,
        unreadCount,
        unreadByCompany,
        refreshUnread,
        isSyncing,
        lastSyncedAt,
        syncGeneration,
        onCompose,
        setOnCompose,
        onSync,
        setOnSync,
        onOpenConfig,
        setOnOpenConfig,
      }}
    >
      {children}
    </EmailContext.Provider>
  );
}

export function useEmailContext() {
  const ctx = useContext(EmailContext);
  if (!ctx) throw new Error("useEmailContext must be used within EmailProvider");
  return ctx;
}

export function useOptionalEmailContext() {
  return useContext(EmailContext);
}

export function formatLastEmailSync(date: Date | null): string | null {
  if (!date) return null;
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return "ahora";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  return `hace ${hours} h`;
}
