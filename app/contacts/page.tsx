"use client";
import { Suspense, useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useToast } from "@/src/context/ToastContext";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useHeader } from "@/src/context/HeaderContext";
import { useAi } from "@/src/hooks/useAi";
import { HugeiconsIcon } from "@hugeicons/react";
import { Delete01Icon, PencilEdit01Icon, Search01Icon, Add01Icon } from "@hugeicons/core-free-icons";
import { input as inputCls } from "@/src/lib/crm-ui";
import ContactDialog, { fullName, type ContactRow } from "@/src/components/contacts/ContactDialog";
import { contactCompany, groupByCompany, matchesWords } from "@/src/lib/contact-company";
import { plural, vaultRequest } from "@/src/lib/vault-ui";
import { ContactAvatar } from "@/src/components/ui/EntityIcon";
import { ActionMenu, Button, Chip, DataTable, EmptyState, Enter, ErrorState, FilterBar, PageHeader, Segmented, Skeleton } from "@/src/components/ui";
import { ShortLabel } from "@/src/components/ui/ShortLabel";
import { useCreateIntent, type CreatePrefill } from "@/src/hooks/useCreateIntent";

const PAGE = 100;

function ContactsContent() {
  const router = useRouter();
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const { setConfig, resetState, sortField, sortOrder } = useHeader();

  const [contacts, setContacts] = useState<ContactRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [viewMode, setViewMode] = useState<"list" | "company">("list");
  const [limit, setLimit] = useState(PAGE);
  // Ventana abierta: `null` cerrada, `"new"` alta, o el contacto que se edita.
  const [dialog, setDialog] = useState<ContactRow | "new" | null>(null);
  /** Viene de Empresas con `?empresa=`: solo los contactos de esa ficha. */
  const companyFilter = useSearchParams().get("empresa") ?? "";

  useEffect(() => {
    resetState();
  }, []);

  useEffect(() => {
    setConfig({
      title: "Contactos",
      titleBadge: loading ? undefined : contacts.length,
      sortOptions: [
        { label: "Nombre", value: "name" },
        { label: "Correo", value: "email" },
        { label: "Empresa", value: "company" },
      ],
      pageHeader: true,
    });
    return () => setConfig({});
  }, [loading, contacts.length]);

  const { setPageContext } = useAi();
  useEffect(() => {
    setPageContext({ page: "contacts", label: "Lista de contactos", data: { count: contacts.length } });
    return () => setPageContext(null);
  }, [contacts.length]);

  async function fetchContacts() {
    const result = await vaultRequest<ContactRow[]>("cargar los contactos", "/api/contacts");
    if (result.ok) setContacts(result.data);
    setLoadError(result.ok ? "" : result.error);
    setLoading(false);
  }

  useEffect(() => {
    queueMicrotask(() => void fetchContacts());
  }, []);

  // Solo vale para la ventana que abre el buscador; al cerrarla se olvida.
  const [prefill, setPrefill] = useState<CreatePrefill>();
  useCreateIntent("contacto", (data) => {
    setPrefill(data);
    setDialog("new");
  });

  const [search, setSearch] = useState("");
  const displayed = useMemo(() => {
    // Sin acentos ni mayúsculas, y por palabras: «ana acme» encuentra a Ana, de Acme.
    const result = contacts.filter((c) => (!companyFilter || c.company?.id === companyFilter) && matchesWords(search, fullName(c), c.email, c.phone, contactCompany(c)));
    if (sortField) {
      result.sort((a, b) => {
        const key = (c: ContactRow) => (sortField === "email" ? c.email : sortField === "company" ? contactCompany(c) : fullName(c)) || "";
        const [aVal, bVal] = [key(a), key(b)];
        // Los que no tienen el dato van al final, en cualquier orden.
        if (!aVal || !bVal) return aVal ? -1 : bVal ? 1 : 0;
        return aVal.localeCompare(bVal, "es") * (sortOrder === "asc" ? 1 : -1);
      });
    }
    return result;
  }, [contacts, sortField, sortOrder, search, companyFilter]);

  const handleDelete = async (contact: ContactRow) => {
    const isConfirmed = await confirm({
      title: `¿Eliminar a ${fullName(contact)}?`,
      description: "Se borra también su historial de campañas. Sus deals, citas, tareas y cotizaciones se quedan, pero sin este contacto. No se puede deshacer.",
      confirmText: "Eliminar",
      cancelText: "Cancelar",
      variant: "danger",
    });
    if (!isConfirmed) return;
    const result = await vaultRequest(`eliminar a ${fullName(contact)}`, `/api/contacts/${contact.id}`, "DELETE");
    if (!result.ok) return addToast(result.error, "error");
    setContacts((current) => current.filter((c) => c.id !== contact.id));
    addToast("Contacto eliminado.", "success");
  };

  const clearFilters = () => {
    setSearch("");
    // Con `null` Next se entera del cambio; con su propio estado lo daría por hecho y el filtro seguiría puesto.
    window.history.replaceState(null, "", window.location.pathname);
  };

  const handleSaved = (saved: ContactRow, hidden: boolean) => {
    const editing = dialog !== "new";
    if (hidden) {
      setContacts((current) => current.filter((c) => c.id !== saved.id));
      setDialog(null);
      return addToast("Contacto guardado. No sale en la lista porque su empresa tiene los contactos ocultos.", "success");
    }
    setContacts((current) => (editing ? current.map((c) => (c.id === saved.id ? { ...c, ...saved } : c)) : [saved, ...current]));
    setDialog(null);
    // Con el filtro de una empresa puesto, uno de otra quedaría guardado pero invisible.
    if (companyFilter && saved.company?.id !== companyFilter) clearFilters();
    if (editing) addToast("Contacto actualizado.", "success");
    else addToast("Contacto creado.", "success", { label: "Abrir", onClick: () => router.push(`/contacts/${saved.id}`) });
  };

  const grouped = useMemo(() => groupByCompany(displayed), [displayed]);

  const rowActions = (c: ContactRow) => (
    <div className="flex items-center justify-end gap-1">
      <button
        type="button"
        onClick={() => setDialog(c)}
        aria-label={`Editar a ${fullName(c)}`}
        className="crm-press flex size-11 items-center justify-center rounded-control text-text-secondary hover:bg-surface-sidebar hover:text-action-ink lg:size-10"
      >
        <HugeiconsIcon icon={PencilEdit01Icon} size={16} />
      </button>
      <ActionMenu
        portal
        label={`Más acciones de ${fullName(c)}`}
        items={[{ key: "delete", label: "Eliminar contacto", icon: Delete01Icon, tone: "danger", onSelect: () => handleDelete(c) }]}
      />
    </div>
  );

  const person = (c: ContactRow) => (
    <Link href={`/contacts/${c.id}`} className="flex min-w-0 items-center gap-3 hover:underline">
      <ContactAvatar />
      <span className="truncate font-semibold text-text-primary" title={fullName(c)}>
        {c.firstName} {c.lastName}
      </span>
    </Link>
  );

  const columns = [
    { key: "name", header: "Nombre", render: person },
    { key: "email", header: "Correo", render: (c: ContactRow) => (c.email ? <a href={`mailto:${c.email}`} className="text-text-secondary hover:text-text-primary hover:underline">{c.email}</a> : <span className="text-text-secondary">Sin correo</span>) },
    { key: "phone", header: "Teléfono", render: (c: ContactRow) => (c.phone ? <a href={`tel:${c.phone}`} className="tabular-nums text-text-secondary hover:text-text-primary hover:underline">{c.phone}</a> : <span className="text-text-secondary">Sin teléfono</span>) },
    {
      key: "company",
      header: "Empresa",
      render: (c: ContactRow) => (contactCompany(c) ? <span className="block max-w-56 truncate text-text-primary" title={contactCompany(c)!}>{contactCompany(c)}</span> : <span className="text-text-secondary">Sin empresa</span>),
    },
    { key: "actions", header: "Acciones", align: "right" as const, render: rowActions },
  ];

  const mobileRowFor = (showCompany: boolean) => function MobileContactRow(c: ContactRow) {
    return (
    <>
      <ContactAvatar />
      <div className="min-w-0 flex-1">
        <Link href={`/contacts/${c.id}`} className="block truncate font-semibold text-text-primary hover:underline">{c.firstName} {c.lastName}</Link>
        <p className="truncate text-xs text-text-secondary">
          {[showCompany ? contactCompany(c) : null, c.email].filter(Boolean).join(" · ") || "Sin correo"}
        </p>
        {c.phone && (
          <a href={`tel:${c.phone}`} className="inline-flex min-h-11 lg:min-h-10 items-center text-xs font-medium tabular-nums text-action-ink">
            {c.phone}
          </a>
        )}
      </div>
      {rowActions(c)}
    </>
    );
  };
  const mobileRow = mobileRowFor(true);

  const filtering = Boolean(search.trim() || companyFilter);
  const filterName = companyFilter ? (contacts.find((c) => c.company?.id === companyFilter)?.company?.name ?? "esta empresa") : "";

  const emptyContacts = filtering ? (
    <EmptyState title="Ningún contacto coincide" body="Prueba con otro nombre, correo, teléfono o empresa." action={<Button variant="outline" onClick={clearFilters}>Ver todos</Button>} />
  ) : (
    <EmptyState title="Aún no hay contactos" body="Guarda aquí a las personas con las que trabajas." action={<Button onClick={() => setDialog("new")}>Agregar contacto</Button>} />
  );

  return (
    <main className="crm-mobile-bottom-clearance flex-1 min-h-0 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
      <Enter index={0}>
        <PageHeader
          title="Contactos"
          subtitle={loading ? "Cargando contactos…" : filtering ? `${displayed.length} de ${plural(contacts.length, "contacto", "contactos")}` : "Las personas con las que trabajas y su empresa."}
          actions={
            <Button
              type="button"
              onClick={() => setDialog("new")}
            >
              <HugeiconsIcon icon={Add01Icon} size={16} aria-hidden="true" />
              <ShortLabel verb="Agregar" noun="contacto" />
            </Button>
          }
        />
      </Enter>

      <Enter index={1}>
        <FilterBar
          search={
            <div className="relative">
              <HugeiconsIcon icon={Search01Icon} size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
              <input
                type="search"
                aria-label="Buscar contactos"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setLimit(PAGE);
                }}
                placeholder="Nombre, correo o empresa"
                className={`${inputCls} pl-9`}
              />
            </div>
          }
          segments={
            <Segmented
              label="Vista"
              value={viewMode}
              onChange={(v) => setViewMode(v as "list" | "company")}
              options={[
                { value: "list", label: "Lista" },
                { value: "company", label: "Por empresa" },
              ]}
            />
          }
          actions={companyFilter ? <Button variant="outline" size="sm" onClick={clearFilters}>Solo {filterName} · Ver todos</Button> : undefined}
        />
      </Enter>

      <Enter index={2}>
        {loading ? (
          <div className="overflow-hidden rounded-surface border border-line bg-surface-elevated">
            <Skeleton shape="rows" count={6} label="Cargando contactos" />
          </div>
        ) : loadError ? (
          <div className="rounded-surface border border-line bg-surface-elevated">
            <ErrorState title={loadError} onRetry={() => { setLoading(true); fetchContacts(); }} />
          </div>
        ) : viewMode === "list" ? (
          <section className="overflow-hidden rounded-surface border border-line bg-surface-elevated">
            <DataTable label="Contactos" columns={columns} rows={displayed.slice(0, limit)} getKey={(c: ContactRow) => c.id} mobileRow={mobileRow} empty={emptyContacts} />
            {displayed.length > limit && (
              <div className="flex flex-wrap items-center justify-center gap-3 border-t border-line p-3 text-sm text-text-secondary">
                <span>{limit} de {displayed.length}</span>
                <Button variant="outline" size="sm" onClick={() => setLimit((current) => current + PAGE)}>Mostrar más</Button>
              </div>
            )}
          </section>
        ) : grouped.length === 0 ? (
          <div className="rounded-surface border border-line bg-surface-elevated">{emptyContacts}</div>
        ) : (
          <div className="flex flex-col gap-4">
            {grouped.map(({ key, name, items }) => {
              const title = name ?? "Sin empresa";
              return (
                <section key={key} aria-label={title} className="overflow-hidden rounded-surface border border-line bg-surface-elevated">
                  <header className="flex min-h-14 items-center gap-2 border-b border-line px-4 sm:px-5">
                    <h2 className="min-w-0 flex-1 truncate text-base font-semibold text-text-primary">{title}</h2>
                    <Chip>{plural(items.length, "contacto", "contactos")}</Chip>
                  </header>
                  <DataTable
                    label={`Contactos de ${title}`}
                    columns={columns.filter((col) => col.key !== "company")}
                    rows={items}
                    getKey={(c: ContactRow) => c.id}
                    mobileRow={mobileRowFor(false)}
                    empty={<EmptyState title="Sin contactos en esta empresa" />}
                  />
                </section>
              );
            })}
          </div>
        )}
      </Enter>

      {dialog && <ContactDialog key={dialog === "new" ? "new" : dialog.id} contact={dialog === "new" ? null : dialog} prefill={prefill} others={contacts} onClose={() => { setDialog(null); setPrefill(undefined); }} onSaved={(saved, hidden) => { setPrefill(undefined); handleSaved(saved, hidden); }} />}
    </main>
  );
}

export default function ContactsPage() {
  return (
    <Suspense fallback={<div className="px-4 py-5 sm:px-6 sm:py-6"><Skeleton shape="rows" count={6} label="Cargando contactos" /></div>}>
      <ContactsContent />
    </Suspense>
  );
}
