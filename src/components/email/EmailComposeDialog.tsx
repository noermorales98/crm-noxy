"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { MailCompany } from "@/src/components/email/types";
import { mailUrl, useComposer } from "@/src/components/email/useComposer";
import { Button, Dialog, EmptyState, Skeleton } from "@/src/components/ui";
import { vaultRequest } from "@/src/lib/vault-ui";

/** El redactor de Correo, encima de cualquier pantalla. Guarda en Borradores igual que allí y solo envía con su botón. */
export default function EmailComposeDialog({ to, onClose }: { to?: string; onClose: () => void }) {
  const router = useRouter();
  const [companies, setCompanies] = useState<MailCompany[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const { modal, start } = useComposer({
    companies: companies ?? [],
    selectedCompanyId: null,
    openId: null,
    readable: false,
    onDraftChanged: () => {},
    onDraftClosed: async () => {},
    onSent: async () => {},
    onOpenDraft: (id) => router.push(mailUrl("drafts", id)),
    onLeft: onClose,
  });

  useEffect(() => {
    let cancelled = false;
    void vaultRequest<MailCompany[]>("abrir tu correo", "/api/companies").then((result) => {
      if (cancelled) return;
      if (result.ok && Array.isArray(result.data)) setCompanies(result.data);
      else setError(result.ok ? "No se pudo abrir tu correo." : result.error);
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const canSend = Boolean(companies?.some((company) => company.smtpHost));
  // Espera a las cuentas: el redactor elige la de envío al empezar.
  const started = useRef(false);
  useEffect(() => {
    if (!canSend || started.current) return;
    started.current = true;
    void start("new", to ? { to } : {});
  }, [canSend, start, to]);

  if (modal) return modal;
  // Ya se escribió y se está cerrando.
  if (canSend) return null;
  return (
    <Dialog title="Nuevo correo" onClose={onClose}>
      {error ? (
        <EmptyState
          title="No se puede escribir ahora"
          body={error}
          action={
            <Button
              variant="outline"
              onClick={() => {
                setError("");
                setAttempt((count) => count + 1);
              }}
            >
              Reintentar
            </Button>
          }
        />
      ) : companies ? (
        <EmptyState
          title="Falta una cuenta de envío"
          body="Conéctala en Correo y podrás escribir desde cualquier pantalla."
          action={
            <Button
              onClick={() => {
                onClose();
                router.push("/emails");
              }}
            >
              Ir a Correo
            </Button>
          }
        />
      ) : (
        <Skeleton shape="rows" count={3} label="Cargando tus cuentas de correo" />
      )}
    </Dialog>
  );
}
