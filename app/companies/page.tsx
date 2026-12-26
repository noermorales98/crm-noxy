"use client";

import { useAiPageContext } from "@/src/components/ai/AskAiButton";
import Link from "next/link";
import { useState, useEffect, useMemo } from "react";
import { useToast } from "@/src/context/ToastContext";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useHeader } from "@/src/context/HeaderContext";
import { HugeiconsIcon } from "@hugeicons/react";
import { Delete01Icon, Search01Icon, MailSetting01Icon, GlobeIcon, PencilEdit01Icon, ViewIcon, ViewOffSlashIcon, Add01Icon } from "@hugeicons/core-free-icons";
import { input as inputCls } from "@/src/lib/crm-ui";
import CompanyDialog, { type CompanyRow } from "@/src/components/companies/CompanyDialog";
import SendingMailDialog from "@/src/components/companies/SendingMailDialog";
import { matchesText, plural, vaultHref, vaultRequest } from "@/src/lib/vault-ui";
import { CompanyAvatar, useCompanyIcons } from "@/src/components/ui/EntityIcon";
import { ActionMenu, Button, DataTable, EmptyState, Enter, ErrorState, FilterBar, PageHeader, Skeleton } from "@/src/components/ui";
import { ShortLabel } from "@/src/components/ui/ShortLabel";
import { useCreateIntent } from "@/src/hooks/useCreateIntent";

export default function CompaniesPage() {
  useAiPageContext({ page: "companies", label: "Lista de empresas" });
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const { setConfig, resetState, sortField, sortOrder } = useHeader();

  const [companies, setCompanies] = useState<CompanyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  // Ventana abierta: `null` cerrada, `"new"` alta, o la empresa que se edita.
  const [dialog, setDialog] = useState<CompanyRow | "new" | null>(null);
  const [mailOf, setMailOf] = useState<CompanyRow | null>(null);
  const { iconFor, setIcon } = useCompanyIcons();

  useEffect(() => {
    resetState();
  }, []);

  useEffect(() => {
    setConfig({
      title: "Empresas",
      titleBadge: loading ? undefined : companies.length,
      sortOptions: [
        { label: "Nombre", value: "name" },
        { label: "Industria", value: "industry" },
        { label: "Contactos", value: "contacts" },
      ],
      pageHeader: true,
    });
    return () => setConfig({});
  }, [loading, companies.length]);

  async function fetchCompanies() {
    const result = await vaultRequest<CompanyRow[]>("cargar las empresas", "/api/companies");
    if (result.ok) setCompanies(result.data);
    setLoadError(result.ok ? "" : result.error);
    setLoading(false);
  }

  useEffect(() => {
    queueMicrotask(() => void fetchCompanies());
  }, []);

  const [prefillName, setPrefillName] = useState("");
  useCreateIntent("empresa", (prefill) => {
    setPrefillName(prefill?.name ?? "");
    setDialog("new");
  });

  const displayed = useMemo(() => {
    const result = companies.filter((c) => matchesText(search, c.name, c.industry, c.website));
    const direction = sortOrder === "asc" ? 1 : -1;
    if (sortField === "contacts") result.sort((a, b) => ((a._count?.contacts ?? 0) - (b._count?.contacts ?? 0)) * direction);
    else if (sortField) {
      const key = (c: CompanyRow) => (sortField === "industry" ? c.industry : c.name) || "";
      // Las que no tienen el dato van al final, en cualquier orden.
      result.sort((a, b) => (!key(a) || !key(b) ? (key(a) ? -1 : key(b) ? 1 : 0) : key(a).localeCompare(key(b), "es") * direction));
    }
    return result;
  }, [companies, sortField, sortOrder, search]);

  const setHidden = async (company: CompanyRow, hideContacts: boolean, undo = true) => {
    const result = await vaultRequest<CompanyRow>("cambiar la visibilidad de sus contactos", "/api/companies", "PUT", { id: company.id, hideContacts });
    if (!result.ok) return addToast(result.error, "error");
    setCompanies((current) => current.map((c) => (c.id === company.id ? { ...c, hideContacts } : c)));
    addToast(
      hideContacts ? `Los contactos de ${company.name} ya no salen en las listas. No se borraron.` : `Los contactos de ${company.name} vuelven a verse.`,
      "success",
      undo ? { label: "Deshacer", onClick: () => void setHidden(company, !hideContacts, false) } : undefined,
    );
  };

  const handleDelete = async (company: CompanyRow) => {
    // Primero se cuenta: nadie confirma un borrado sin saber qué se lleva por delante.
    const counts = await vaultRequest<{ contacts: number; emails: number; campaigns: number; forms: number; taskCategories: number }>(`comprobar qué hay en ${company.name}`, `/api/companies/${company.id}`);
    if (!counts.ok) return addToast(counts.error, "error");
    const n = counts.data;
    const lost = [
      n.emails && plural(n.emails, "correo", "correos"),
      n.campaigns && plural(n.campaigns, "campaña", "campañas"),
      n.forms && plural(n.forms, "formulario", "formularios"),
      n.taskCategories && plural(n.taskCategories, "categoría de tareas", "categorías de tareas"),
    ].filter((part): part is string => Boolean(part));
    const isConfirmed = await confirm({
      title: `¿Eliminar ${company.name}?`,
      description: `${lost.length ? `Se borran con ella: ${lost.join(", ")}.` : "No tiene correos, campañas ni formularios."} ${n.contacts ? `${plural(n.contacts, "contacto se queda", "contactos se quedan")}, sin ficha de empresa.` : ""} No se puede deshacer.`,
      confirmText: "Eliminar",
      cancelText: "Cancelar",
      variant: "danger",
    });
    if (!isConfirmed) return;
    const result = await vaultRequest(`eliminar ${company.name}`, `/api/companies/${company.id}`, "DELETE");
    if (!result.ok) return addToast(result.error, "error");
    setCompanies((current) => current.filter((c) => c.id !== company.id));
    addToast("Empresa eliminada.", "success");
  };

  const primaryAction = (
    <Button
      type="button"
      onClick={() => setDialog("new")}
    >
      <HugeiconsIcon icon={Add01Icon} size={16} aria-hidden="true" />
      <ShortLabel verb="Agregar" noun="empresa" />
    </Button>
  );

  const rowActions = (c: CompanyRow, withMail = false) => (
    <div className="flex items-center justify-end gap-1">
      {withMail && (
        <button
          type="button"
          onClick={() => setMailOf(c)}
          aria-label={`Correo de envío de ${c.name}: ${c.smtpHost ? "configurado" : "sin configurar"}`}
          title={c.smtpHost ? "Correo de envío configurado" : "Configurar correo de envío"}
          className="crm-press relative flex size-11 items-center justify-center rounded-control text-text-secondary hover:bg-surface-sidebar hover:text-action-ink lg:size-10"
        >
          <HugeiconsIcon icon={MailSetting01Icon} size={16} />
          {c.smtpHost && <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-success" aria-hidden="true" />}
        </button>
      )}
      <button
        type="button"
        onClick={() => setDialog(c)}
        aria-label={`Editar ${c.name}`}
        className="crm-press flex size-11 items-center justify-center rounded-control text-text-secondary hover:bg-surface-sidebar hover:text-action-ink lg:size-10"
      >
        <HugeiconsIcon icon={PencilEdit01Icon} size={16} />
      </button>
      <ActionMenu
        portal
        label={`Más acciones de ${c.name}`}
        items={[
          { key: "contacts", label: c.hideContacts ? "Mostrar contactos" : "Ocultar contactos", icon: c.hideContacts ? ViewIcon : ViewOffSlashIcon, onSelect: () => void setHidden(c, !c.hideContacts) },
          { key: "delete", label: "Eliminar empresa", icon: Delete01Icon, tone: "danger", onSelect: () => handleDelete(c) },
        ]}
      />
    </div>
  );

  // Con los contactos ocultos, su lista saldría vacía: solo el número, sin enlace.
  const contactsLink = (c: CompanyRow) => {
    const count = c._count?.contacts || 0;
    const label = plural(count, "contacto", "contactos");
    if (c.hideContacts) return <span className="text-text-secondary">{label} · ocultos</span>;
    if (!count) return <span className="text-text-secondary">Sin contactos</span>;
    return <Link href={`/contacts?empresa=${c.id}`} className="inline-flex min-h-11 items-center text-text-primary hover:underline lg:min-h-0">{label}</Link>;
  };

  const website = (c: CompanyRow, whenEmpty: string | null = "Sin sitio web") => {
    if (!c.website) return whenEmpty && <span className="text-text-secondary">{whenEmpty}</span>;
    const label = c.website.replace(/^https?:\/\//, "").replace(/\/$/, "");
    const href = vaultHref(c.website);
    if (!href) return <span className="truncate text-text-secondary">{label}</span>;
    return (
      <a href={href} target="_blank" rel="noreferrer" className="inline-flex min-h-11 min-w-0 max-w-full items-center gap-1.5 font-medium text-action-ink hover:text-action-ink-hover lg:min-h-0">
        <HugeiconsIcon icon={GlobeIcon} size={14} aria-hidden="true" />
        <span className="truncate">{label}</span>
      </a>
    );
  };

  const columns = [
    {
      key: "name",
      header: "Empresa",
      render: (c: CompanyRow) => (
        <button type="button" onClick={() => setDialog(c)} title={`Editar ${c.name}`} className="flex min-w-0 max-w-72 items-center gap-3 rounded-control text-left hover:underline">
          <CompanyAvatar icon={iconFor(c.id)} />
          <span className="truncate font-semibold text-text-primary">{c.name}</span>
        </button>
      ),
    },
    { key: "industry", header: "Industria", render: (c: CompanyRow) => (c.industry ? <span className="text-text-secondary">{c.industry}</span> : <span className="text-text-secondary">Sin industria</span>) },
    { key: "website", header: "Sitio web", render: (c: CompanyRow) => website(c) },
    { key: "contacts", header: "Contactos", render: contactsLink },
    { key: "actions", header: "Acciones", align: "right" as const, render: (c: CompanyRow) => rowActions(c, true) },
  ];

  // Móvil: tarjeta compacta. Las acciones (editar, correo de envío, ocultar contactos, eliminar) viven en el menú «⋯».
  const mobileRow = (c: CompanyRow) => {
    return (
      <div className="flex min-w-0 flex-1 items-start gap-3 py-1">
        <CompanyAvatar icon={iconFor(c.id)} />
        <div className="min-w-0 flex-1 text-xs">
          <button type="button" onClick={() => setDialog(c)} className="block min-h-11 max-w-full truncate text-left text-base font-semibold text-text-primary">{c.name}</button>
          {c.industry && <p className="line-clamp-2 text-text-secondary">{c.industry}</p>}
          {c.website && <div className="flex min-w-0 text-sm">{website(c, null)}</div>}
          <p className="flex flex-wrap items-center gap-x-2 text-text-secondary">
            {contactsLink(c)}
            <span>{c.smtpHost ? "Correo de envío listo" : "Sin correo de envío"}</span>
          </p>
        </div>
        <ActionMenu
          portal
          label={`Acciones de ${c.name}`}
          items={[
            { key: "edit", label: "Editar empresa", icon: PencilEdit01Icon, onSelect: () => setDialog(c) },
            { key: "smtp", label: c.smtpHost ? "Correo de envío" : "Configurar correo de envío", icon: MailSetting01Icon, onSelect: () => setMailOf(c) },
            { key: "contacts", label: c.hideContacts ? "Mostrar contactos" : "Ocultar contactos", icon: c.hideContacts ? ViewIcon : ViewOffSlashIcon, onSelect: () => void setHidden(c, !c.hideContacts) },
            { key: "delete", label: "Eliminar empresa", icon: Delete01Icon, tone: "danger", onSelect: () => handleDelete(c) },
          ]}
        />
      </div>
    );
  };

  return (
    <main className="crm-mobile-bottom-clearance flex-1 min-h-0 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
      <Enter index={0}>
        <PageHeader
          title="Empresas"
          subtitle={loading ? "Cargando empresas…" : search.trim() ? `${displayed.length} de ${plural(companies.length, "empresa", "empresas")}` : "Fichas de empresa y su correo de envío. Un contacto puede tener empresa sin ficha."}
          actions={primaryAction}
        />
      </Enter>
      <Enter index={1}>
        <FilterBar
          search={
            <div className="relative">
              <HugeiconsIcon icon={Search01Icon} size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary" aria-hidden="true" />
              <input type="search" aria-label="Buscar empresas" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nombre, industria o sitio web" className={`${inputCls} pl-9`} />
            </div>
          }
        />
      </Enter>
      <Enter index={2}>
        {loading ? (
          <div className="overflow-hidden rounded-surface border border-line bg-surface-elevated">
            <Skeleton shape="rows" count={6} label="Cargando empresas" />
          </div>
        ) : loadError ? (
          <div className="rounded-surface border border-line bg-surface-elevated">
            <ErrorState title={loadError} onRetry={() => { setLoading(true); fetchCompanies(); }} />
          </div>
        ) : (
          <section className="overflow-hidden rounded-surface border border-line bg-surface-elevated">
            <DataTable
              label="Empresas"
              columns={columns}
              rows={displayed}
              getKey={(c: CompanyRow) => c.id}
              mobileRow={mobileRow}
              empty={
                search.trim() ? (
                  <EmptyState title="Ninguna empresa coincide" body="Prueba con otro nombre, industria o sitio web." action={<Button variant="outline" onClick={() => setSearch("")}>Ver todas</Button>} />
                ) : (
                  <EmptyState title="Aún no hay empresas" body="Crea una ficha solo si vas a enviar correos con ella o a reunir varios contactos. Para lo demás basta con escribir el nombre en el contacto." action={primaryAction} />
                )
              }
            />
          </section>
        )}
      </Enter>

      {dialog && (
        <CompanyDialog
          key={dialog === "new" ? "new" : dialog.id}
          company={dialog === "new" ? null : dialog}
          prefillName={prefillName}
          others={companies}
          icon={dialog === "new" ? "building" : iconFor(dialog.id)}
          onClose={() => { setDialog(null); setPrefillName(""); }}
          onSaved={(saved, icon) => {
            setPrefillName("");
            const editing = dialog !== "new";
            setIcon(saved.id, icon);
            setCompanies((current) => (editing ? current.map((c) => (c.id === saved.id ? { ...c, ...saved } : c)) : [saved, ...current]));
            setDialog(null);
            addToast(editing ? "Empresa actualizada." : "Empresa creada.", "success");
          }}
        />
      )}
      {mailOf && (
        <SendingMailDialog
          company={mailOf}
          onClose={() => setMailOf(null)}
          onSaved={(smtpHost) => {
            setCompanies((current) => current.map((c) => (c.id === mailOf.id ? { ...c, smtpHost } : c)));
            setMailOf(null);
            addToast("Correo de envío guardado.", "success");
          }}
        />
      )}
    </main>
  );
}
