"use client";

import Link from "next/link";
import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon } from "@hugeicons/core-free-icons";
import { Button, DataTable, EmptyState, Enter, PageHeader, StatStrip, buttonClass } from "@/src/components/ui";
import { ShortLabel } from "@/src/components/ui/ShortLabel";
import { ContactAvatar } from "@/src/components/ui/EntityIcon";
import { matchesText, plural, type VaultClient } from "@/src/lib/vault-ui";
import { useAddClient } from "./useAddClient";
import SearchField from "./SearchField";

/** `updatedLabel`: fecha ya escrita en el servidor, para que no cambie al hidratar. */
type Row = VaultClient & { updatedLabel: string | null };

export default function VaultHome({ clients, canManage }: { clients: Row[]; canManage: boolean }) {
  const [query, setQuery] = useState("");
  const { openNew, openExisting, dialogs } = useAddClient();
  const rows = clients.filter((client) => matchesText(query, client.name, client.company));

  const newButton = (
    <Button onClick={openNew}>
      <HugeiconsIcon icon={Add01Icon} size={16} aria-hidden="true" />
      <ShortLabel verb="Nuevo" noun="cliente" />
    </Button>
  );
  const existingButton = <Button variant="secondary" onClick={openExisting}>Agregar existente</Button>;

  const columns = [
    {
      key: "name",
      header: "Cliente",
      render: (row: Row) => (
        <Link href={`/boveda/${row.id}`} title={row.name} className="flex min-w-0 max-w-80 items-center gap-3 rounded-control outline-none focus-visible:ring-2 focus-visible:ring-focus">
          <ContactAvatar />
          <span className="truncate font-medium text-text-primary">{row.name}</span>
        </Link>
      ),
    },
    { key: "company", header: "Empresa", render: (row: Row) => <span className="text-text-secondary">{row.company ?? "—"}</span> },
    { key: "entries", header: "Accesos", align: "right" as const, render: (row: Row) => row.entries },
    { key: "updated", header: "Último cambio", render: (row: Row) => <span className="text-text-secondary">{row.updatedLabel ?? "—"}</span> },
    {
      key: "actions",
      header: "Acciones",
      align: "right" as const,
      render: (row: Row) => <Link href={`/boveda/${row.id}`} aria-label={`Abrir ${row.name}`} className={buttonClass({ variant: "outline", size: "xs" })}>Abrir</Link>,
    },
  ];

  return (
    <main data-vault className="crm-mobile-bottom-clearance flex min-h-0 flex-1 flex-col gap-5 overflow-x-hidden overflow-y-auto bg-surface-app px-4 py-5 sm:px-6 sm:py-6">
      <Enter index={0}>
        <PageHeader
          title="Bóveda"
          subtitle="Contraseñas y redes sociales de tus clientes. Las contraseñas se guardan cifradas."
          actions={canManage && clients.length > 0 ? newButton : undefined}
        />
      </Enter>
      {clients.length > 0 && (
        <>
          <Enter index={1}>
            <StatStrip
              items={[
                { label: "Clientes", value: clients.length },
                { label: "Accesos guardados", value: clients.reduce((sum, row) => sum + row.entries, 0) },
                { label: "Sin accesos", value: clients.filter((row) => row.entries === 0).length },
              ]}
            />
          </Enter>
          <div className="flex flex-wrap items-center gap-3">
            <div className="w-full sm:max-w-sm"><SearchField value={query} onChange={setQuery} label="Buscar cliente o empresa" placeholder="Buscar cliente o empresa…" /></div>
            {canManage && existingButton}
            <p role="status" className="text-sm text-text-secondary">{query.trim() ? `${rows.length} de ${clients.length}` : ""}</p>
          </div>
        </>
      )}
      <Enter index={2}>
        <section className="overflow-hidden rounded-surface border border-line bg-surface-elevated">
          <DataTable
            label="Clientes de la bóveda"
            columns={columns}
            rows={rows}
            getKey={(row: Row) => row.id}
            mobileRow={(row: Row) => (
              <Link href={`/boveda/${row.id}`} className="flex min-h-12 w-full min-w-0 items-center gap-3">
                <ContactAvatar />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-text-primary">{row.name}</span>
                  <span className="block truncate text-xs text-text-secondary">{plural(row.entries, "acceso", "accesos")}{row.company ? ` · ${row.company}` : ""}</span>
                </span>
              </Link>
            )}
            empty={
              clients.length > 0 ? (
                <EmptyState title="Ningún cliente coincide" action={<Button variant="secondary" onClick={() => setQuery("")}>Quitar la búsqueda</Button>} />
              ) : (
                <EmptyState
                  title="Aún no hay clientes"
                  body={canManage ? "Crea uno, o agrega una empresa o un contacto que ya tengas en el CRM." : "Pide a alguien con permiso de CRM que agregue el primero."}
                  action={canManage ? <div className="flex flex-wrap justify-center gap-2">{newButton}{existingButton}</div> : undefined}
                />
              )
            }
          />
        </section>
      </Enter>
      {dialogs}
    </main>
  );
}
