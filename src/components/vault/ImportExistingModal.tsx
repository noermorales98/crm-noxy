"use client";

import { contactCompany } from "@/src/lib/contact-company";
import { useCallback, useEffect, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Building02Icon, User02Icon } from "@hugeicons/core-free-icons";
import { Dialog, ErrorState, Segmented, Skeleton } from "@/src/components/ui";
import { matchesText, vaultRequest, type VaultClient } from "@/src/lib/vault-ui";
import FormError from "./FormError";
import SearchField from "./SearchField";

type Company = { id: string; name: string };
type Contact = {
  id: string;
  firstName: string;
  lastName?: string | null;
  email?: string | null;
  phone?: string | null;
  company?: { id: string; name: string } | null;
};
type Data = { companies: Company[]; contacts: Contact[] };
type Row = { id: string; name: string; detail?: string | null; body: Record<string, unknown> };

const fullName = (contact: Contact) => `${contact.firstName} ${contact.lastName || ""}`.trim();

export default function ImportExistingModal({
  onSuccess,
  onClose,
}: {
  onSuccess: (client: { id: string; name: string }) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"companies" | "contacts">("companies");
  const [data, setData] = useState<Data | null>(null);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [importingId, setImportingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const busy = useRef(false);

  const load = useCallback(async () => {
    const [companies, contacts, clients] = await Promise.all([
      vaultRequest<Company[]>("cargar la lista de empresas", "/api/companies"),
      vaultRequest<Contact[]>("cargar la lista de contactos", "/api/contacts"),
      vaultRequest<VaultClient[]>("cargar la lista de clientes", "/api/vault/clients"),
    ]);
    // Sin alguna de las tres listas se ofrecería algo que ya está, o parecería que no hay nada.
    if (!companies.ok) return setLoadError(companies.error);
    if (!contacts.ok) return setLoadError(contacts.error);
    if (!clients.ok) return setLoadError(clients.error);
    const usedCompanies = new Set(clients.data.map((client) => client.companyId));
    const usedContacts = new Set(clients.data.map((client) => client.contactId));
    setData({
      companies: companies.data.filter((company) => !usedCompanies.has(company.id)),
      contacts: contacts.data.filter((contact) => !usedContacts.has(contact.id)),
    });
  }, []);

  useEffect(() => {
    void (async () => { await load(); })();
  }, [load]);

  const rows: Row[] = !data
    ? []
    : tab === "companies"
      ? data.companies
          .filter((company) => matchesText(search, company.name))
          .map((company) => ({ id: company.id, name: company.name, body: { name: company.name, companyId: company.id } }))
      : data.contacts
          .filter((contact) => matchesText(search, fullName(contact), contact.email, contactCompany(contact)))
          .map((contact) => ({
            id: contact.id,
            name: fullName(contact),
            detail: contactCompany(contact) || contact.email,
            body: { name: fullName(contact), contactId: contact.id, companyId: contact.company?.id || null, contactName: fullName(contact), email: contact.email || null, phone: contact.phone || null },
          }));

  async function importRow(row: Row) {
    if (busy.current) return;
    busy.current = true;
    setImportingId(row.id);
    setError("");
    const result = await vaultRequest<{ id: string; name: string }>(`agregar a «${row.name}»`, "/api/clients", "POST", {
      ...row.body,
      monthlyFee: 0,
      currency: "USD",
      startDate: new Date().toISOString().slice(0, 10),
      billingDay: 1,
    });
    busy.current = false;
    setImportingId(null);
    if (result.ok) onSuccess(result.data);
    else setError(result.error);
  }

  const noun = tab === "companies" ? "empresas" : "contactos";

  return (
    <Dialog title="Agregar existente" onClose={onClose} busy={importingId !== null}>
      <div className="flex flex-col gap-3">
        <p className="text-sm text-text-secondary">Elige a quién agregar. Se crea como cliente y también aparecerá en Suscripciones, con cuota 0.</p>
        <Segmented
          label="Qué agregar"
          value={tab}
          onChange={(value) => setTab(value as "companies" | "contacts")}
          options={[{ value: "companies", label: "Empresas" }, { value: "contacts", label: "Contactos" }]}
        />
        <SearchField value={search} onChange={setSearch} label={tab === "companies" ? "Buscar empresa" : "Buscar contacto"} placeholder={tab === "companies" ? "Buscar empresa…" : "Buscar contacto…"} />
        <FormError>{error}</FormError>
        {loadError ? (
          <ErrorState title={loadError} onRetry={() => { setLoadError(""); void load(); }} />
        ) : !data ? (
          <Skeleton shape="rows" count={4} label={`Cargando ${noun}`} />
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-text-secondary">
            {search.trim() ? `Ningún resultado en ${noun}.` : `No quedan ${noun} por agregar.`}
          </p>
        ) : (
          <ul className="-mx-2 flex flex-col">
            {rows.map((row) => (
              <li key={row.id}>
                <button
                  type="button"
                  disabled={importingId !== null}
                  onClick={() => importRow(row)}
                  className="flex min-h-12 w-full items-center gap-3 rounded-control px-2 py-2 text-left hover:bg-nav-hover disabled:opacity-50"
                >
                  <HugeiconsIcon icon={tab === "companies" ? Building02Icon : User02Icon} size={16} aria-hidden="true" className="shrink-0 text-text-secondary-strong" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-text-primary">{row.name}</span>
                    {row.detail && <span className="block truncate text-xs text-text-secondary">{row.detail}</span>}
                  </span>
                  {importingId === row.id && <span role="status" className="shrink-0 text-xs text-text-secondary">Agregando…</span>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  );
}
