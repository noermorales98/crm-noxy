"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useHeader } from "@/src/context/HeaderContext";
import { ActionMenu, EmptyState, ErrorState, PageHeader, Skeleton, buttonClass } from "@/src/components/ui";
import DeleteVaultClient from "@/src/components/vault/DeleteVaultClient";
import VaultPanel from "@/src/components/vault/VaultPanel";
import VaultClientSearch from "@/src/components/vault/VaultClientSearch";
import { useCanManageClients, useVaultClients } from "@/src/components/vault/useVaultClients";

export default function BovedaClientPage() {
  const { clientId } = useParams<{ clientId: string }>();
  const router = useRouter();
  const { setConfig } = useHeader();
  const canManage = useCanManageClients();
  const { clients, error, retry } = useVaultClients();
  const [deleting, setDeleting] = useState(false);
  const client = clients?.find((item) => item.id === clientId);
  const title = client?.name ?? "Bóveda";

  useEffect(() => {
    setConfig({ title, backHref: "/boveda", pageHeader: true });
    return () => setConfig({});
  }, [title, setConfig]);

  return (
    <main data-vault className="crm-mobile-bottom-clearance flex min-h-0 flex-1 flex-col gap-5 overflow-x-hidden overflow-y-auto bg-surface-app px-4 py-5 sm:px-6 sm:py-6">
      {error ? (
        <ErrorState title={error} onRetry={retry} />
      ) : !clients ? (
        <Skeleton shape="rows" count={6} label="Cargando el cliente" />
      ) : !client ? (
        <EmptyState
          title="Este cliente ya no está en la Bóveda"
          body="Puede que alguien lo haya eliminado o que sea de otra marca."
          action={<Link href="/boveda" className={buttonClass({ variant: "secondary" })}>Ver todos los clientes</Link>}
        />
      ) : (
        <>
          <PageHeader
            title={client.name}
            subtitle="Contraseñas y redes sociales del cliente"
            actions={canManage ? (
              <ActionMenu label="Acciones del cliente" portal items={[{ key: "delete", label: "Eliminar cliente…", tone: "danger", onSelect: () => setDeleting(true) }]} />
            ) : undefined}
          />
          <VaultClientSearch clients={clients} currentId={clientId} />
          <VaultPanel key={clientId} clientId={clientId} />
          {deleting && (
            <DeleteVaultClient
              client={client}
              onClose={() => setDeleting(false)}
              onDeleted={() => {
                router.push("/boveda");
                router.refresh();
              }}
            />
          )}
        </>
      )}
    </main>
  );
}
