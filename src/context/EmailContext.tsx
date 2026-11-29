"use client";

import {
  createContext,
  useContext,
  useState,
  ReactNode,
} from "react";
import { useEmailSync } from "@/src/context/EmailSyncContext";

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
  unreadCount: number;
  setUnreadCount: (n: number) => void;
  isSyncing: boolean;
  lastSyncedAt: Date | null;
  syncGeneration: number;

  onCompose: () => void;
  setOnCompose: (fn: () => void) => void;
  onSync: (reset?: boolean) => void;
  setOnSync: (fn: (reset?: boolean) => void) => void;
  onOpenConfig: (company: Company) => void;
  setOnOpenConfig: (fn: (company: Company) => void) => void;
}

const EmailContext = createContext<EmailContextValue | null>(null);

export function EmailProvider({ children }: { children: ReactNode }) {
  const { isSyncing, lastSyncedAt, syncGeneration } = useEmailSync();
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState<string | null>(null);
  const [folder, setFolder] = useState<EmailFolder>("inbox");
  const [unreadCount, setUnreadCount] = useState(0);
  const [onCompose, setOnComposeRaw] = useState<() => void>(() => () => {});
  const [onSync, setOnSyncRaw] = useState<(reset?: boolean) => void>(() => () => {});
  const [onOpenConfig, setOnOpenConfigRaw] = useState<(company: Company) => void>(() => () => {});

  const setOnCompose = (fn: () => void) => setOnComposeRaw(() => fn);
  const setOnSync = (fn: (reset?: boolean) => void) => setOnSyncRaw(() => fn);
  const setOnOpenConfig = (fn: (company: Company) => void) => setOnOpenConfigRaw(() => fn);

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
        setUnreadCount,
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
  if (mins < 60) return `hace ${mins}m`;
  const hours = Math.floor(mins / 60);
  return `hace ${hours}h`;
}
