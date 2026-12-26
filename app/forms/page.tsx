"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Add01Icon,
  Delete01Icon,
  CodeIcon,
  LinkSquare01Icon,
  Cancel01Icon,
  UserMultipleIcon,
  PencilEdit01Icon,
  Mail01Icon,
  CallIcon,
  Tag01Icon,
  ArrowDown01Icon,
} from "@hugeicons/core-free-icons";
import { useToast } from "@/src/context/ToastContext";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useHeader } from "@/src/context/HeaderContext";
import { input as inputCls } from "@/src/lib/crm-ui";
import { ActionMenu, Chip, DataList, EmptyState, Enter, ErrorState, PageHeader, Skeleton, useDialog } from "@/src/components/ui";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShortLabel } from "@/src/components/ui/ShortLabel";

type Form = {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  companyId: string;
  company: { name: string };
  project?: { name: string };
  createdAt: string;
  _count: { fields: number; contacts?: number };
};

type FormContact = {
  id?: string;
  firstName: string;
  lastName?: string | null;
  email?: string | null;
  phone?: string | null;
  createdAt: string;
  sourceVariant?: { name?: string | null } | null;
  tasks?: { description?: string | null }[];
};

const primaryAction =
  "crm-press inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-action-primary px-4 text-sm font-semibold text-action-primary-foreground hover:bg-action-secondary disabled:opacity-50 lg:min-h-10";
const iconAction =
  "crm-press flex size-11 shrink-0 items-center justify-center rounded-control text-text-secondary transition-colors hover:bg-surface-sidebar hover:text-text-primary lg:size-10";
const dialogShell = "w-full rounded-surface bg-surface-elevated shadow-overlay";

export default function FormsPage() {
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const router = useRouter();
  const { setConfig, resetState, sortField, sortOrder, activeFilters } = useHeader();

  const [forms, setForms] = useState<Form[]>([]);
  const [companies, setCompanies] = useState<{ id: string; name: string }[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [companyId, setCompanyId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [projects, setProjects] = useState<{ id: string; name: string }[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showMoreCreate, setShowMoreCreate] = useState(false);
  const [isContactsModalOpen, setIsContactsModalOpen] = useState(false);
  const [selectedFormForContacts, setSelectedFormForContacts] = useState<Form | null>(null);
  const [formContacts, setFormContacts] = useState<FormContact[]>([]);
  const [isLoadingContacts, setIsLoadingContacts] = useState(false);
  const createDialogRef = useRef<HTMLDivElement>(null);
  const contactsDialogRef = useRef<HTMLDivElement>(null);
  const closeCreate = () => { if (!isSubmitting) setIsModalOpen(false); };
  useDialog(createDialogRef, isModalOpen, closeCreate);
  const openCreate = () => {
    // Con una sola empresa no hay nada que elegir: queda puesta.
    if (!companyId && companies.length === 1) setCompanyId(companies[0].id);
    setShowMoreCreate(false);
    setIsModalOpen(true);
  };
  useDialog(contactsDialogRef, isContactsModalOpen, () => setIsContactsModalOpen(false));

  useEffect(() => {
    resetState();
  }, []);

  useEffect(() => {
    setConfig({
      title: "Formularios",
      titleBadge: isLoading ? undefined : forms.length,
      sortOptions: [
        { label: "Nombre", value: "name" },
        { label: "Fecha de creación", value: "createdAt" },
        { label: "Registrados", value: "contacts" },
      ],
      filterGroups: [
        {
          key: "status",
          label: "Estado",
          options: [
            { label: "Activo", value: "active" },
            { label: "Offline", value: "offline" },
          ],
        },
      ],
      pageHeader: true,
    });
    return () => setConfig({});
  }, [isLoading, forms.length]);

  const fetchForms = async () => {
    setLoadError(false);
    try {
      const res = await fetch("/api/forms");
      if (res.ok) setForms(await res.json());
      else setLoadError(true);
    } catch {
      setLoadError(true);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchCompanies = async () => {
    try { const res = await fetch("/api/companies"); if (res.ok) setCompanies(await res.json()); } catch (e) { console.error(e); }
  };

  const fetchProjects = async () => {
    try { const res = await fetch("/api/projects"); if (res.ok) setProjects(await res.json()); } catch (e) { console.error(e); }
  };

  useEffect(() => {
    fetchForms();
    fetchCompanies();
    fetchProjects();
  }, []);

  const displayed = useMemo(() => {
    let result = [...forms];

    if (activeFilters.status) {
      result = result.filter((f) => (activeFilters.status === "active" ? f.isActive : !f.isActive));
    }

    if (sortField) {
      result = [...result].sort((a, b) => {
        let aVal: string | number = "";
        let bVal: string | number = "";
        if (sortField === "name") { aVal = a.name?.toLowerCase() || ""; bVal = b.name?.toLowerCase() || ""; }
        else if (sortField === "createdAt") { aVal = a.createdAt || ""; bVal = b.createdAt || ""; }
        else if (sortField === "contacts") { aVal = a._count.contacts || 0; bVal = b._count.contacts || 0; }
        if (aVal < bVal) return sortOrder === "asc" ? -1 : 1;
        if (aVal > bVal) return sortOrder === "asc" ? 1 : -1;
        return 0;
      });
    }

    return result;
  }, [forms, sortField, sortOrder, activeFilters]);

  const handleCreateForm = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const res = await fetch("/api/forms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description, companyId, projectId: projectId || null }),
      });
      if (res.ok) {
        const created = await res.json().catch(() => null);
        setName(""); setDescription(""); setProjectId(""); setIsModalOpen(false);
        if (created?.id) router.push(`/forms/${created.id}`);
        else fetchForms();
      }
      else { const err = await res.json(); addToast(err.error || "Error al crear el formulario", "error"); }
    } catch { addToast("Error inesperado.", "error"); }
    finally { setIsSubmitting(false); }
  };

  const handleDelete = async (id: string, formName: string) => {
    const ok = await confirm({
      title: "Eliminar formulario",
      description: `¿Eliminar permanentemente '${formName}'? Esto deshabilitará cualquier embed activo.`,
      confirmText: "Eliminar",
      variant: "danger",
    });
    if (!ok) return;
    try {
      const res = await fetch(`/api/forms/${id}`, { method: "DELETE" });
      if (res.ok) fetchForms();
      else addToast("No se pudo eliminar el formulario.", "error");
    } catch { addToast("Error inesperado.", "error"); }
  };

  const copyToClipboard = (text: string, title: string) => {
    navigator.clipboard.writeText(text);
    addToast(`${title} copiado al portapapeles.`, "success");
  };

  const handleViewContacts = async (form: Form) => {
    setSelectedFormForContacts(form);
    setIsContactsModalOpen(true);
    setIsLoadingContacts(true);
    setFormContacts([]);
    try {
      const res = await fetch(`/api/forms/${form.id}/contacts`);
      if (res.ok) setFormContacts(await res.json());
    } catch { addToast("No se pudieron cargar los registrados.", "error"); }
    finally { setIsLoadingContacts(false); }
  };

  const renderForm = (form: Form) => {
    const formUrl = typeof window !== "undefined" ? `${window.location.origin}/form/${form.id}` : "";
    const iframeCode = `<iframe src="${formUrl}" width="100%" height="600" frameborder="0"></iframe>`;
    return (
      <div className="relative flex w-full min-w-0 items-center gap-3 py-1.5 lg:py-2">
        {/* Toda la fila abre el constructor (el enlace cubre la fila); las acciones quedan por encima. */}
        <Link href={`/forms/${form.id}`} className="group min-w-0 flex-1 rounded-control focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-ink after:absolute after:inset-0">
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate font-semibold text-text-primary group-hover:underline">{form.name}</span>
            <Chip tone={form.isActive ? "done" : "neutral"}>{form.isActive ? "Activo" : "Offline"}</Chip>
          </span>
          {form.description && <span className="mt-0.5 block truncate text-sm text-text-secondary max-sm:hidden">{form.description}</span>}
          <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-text-secondary">
            <span className="truncate">{form.project ? form.project.name : form.company?.name || "Empresa desconocida"}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{form._count.fields} campos</span>
            <span aria-hidden="true" className="lg:hidden">·</span>
            <span className="tabular-nums lg:hidden">{form._count.contacts || 0} registrados</span>
            <span aria-hidden="true" className="max-sm:hidden">·</span>
            <span className="tabular-nums max-sm:hidden">{new Date(form.createdAt).toLocaleDateString("es-MX")}</span>
          </span>
        </Link>
        <div className="relative z-10 shrink-0 lg:hidden">
          <ActionMenu
            label={`Acciones de ${form.name}`}
            portal
            items={[
              { key: "contacts", label: `Ver ${form._count.contacts || 0} registrados`, icon: UserMultipleIcon, onSelect: () => handleViewContacts(form) },
              { key: "link", label: "Copiar enlace público", icon: LinkSquare01Icon, onSelect: () => copyToClipboard(formUrl, "Enlace público") },
              { key: "iframe", label: "Copiar código iframe", icon: CodeIcon, onSelect: () => copyToClipboard(iframeCode, "Código iframe") },
              { key: "delete", label: "Eliminar formulario", icon: Delete01Icon, tone: "danger", onSelect: () => handleDelete(form.id, form.name) },
            ]}
          />
        </div>
        {/* Escritorio: registrados como dato que se abre, y las acciones en una pieza con contorno (como ordenar y filtrar). */}
        <button
          type="button"
          onClick={() => handleViewContacts(form)}
          className="relative z-10 hidden min-h-11 w-28 shrink-0 flex-col items-end justify-center rounded-control px-3 text-right hover:bg-nav-hover lg:flex"
          aria-label={`Ver ${form._count.contacts || 0} registrados de ${form.name}`}
        >
          <span className="text-base font-semibold tabular-nums leading-tight text-text-primary">{form._count.contacts || 0}</span>
          <span className="text-xs text-text-secondary">registrados</span>
        </button>
        <div role="group" aria-label={`Acciones de ${form.name}`} className="relative z-10 hidden shrink-0 items-stretch divide-x divide-line rounded-[var(--radius-button,var(--radius-control))] bg-surface-elevated ring-1 ring-line lg:flex [&>*:first-child]:rounded-l-[inherit] [&>*:last-child]:rounded-r-[inherit]">
          <button type="button" onClick={() => copyToClipboard(formUrl, "Enlace público")} className="relative flex min-h-11 lg:min-h-10 items-center justify-center gap-1.5 px-3 text-sm font-medium text-text-secondary-strong outline-none transition-colors hover:bg-nav-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus" title="Copiar enlace público">
            <HugeiconsIcon icon={LinkSquare01Icon} size={16} aria-hidden="true" />
            Enlace<span className="sr-only"> público de {form.name}</span>
          </button>
          <button type="button" onClick={() => copyToClipboard(iframeCode, "Código iframe")} className="relative flex min-h-11 lg:min-h-10 items-center justify-center gap-1.5 px-3 text-sm font-medium text-text-secondary-strong outline-none transition-colors hover:bg-nav-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus" title="Copiar código para insertar (iframe)">
            <HugeiconsIcon icon={CodeIcon} size={16} aria-hidden="true" />
            Código<span className="sr-only"> iframe de {form.name}</span>
          </button>
          <div className="flex [&_[data-trigger]]:rounded-[inherit]">
            <ActionMenu
              label={`Más acciones de ${form.name}`}
              portal
              items={[
                { key: "builder", label: "Editar en el constructor", icon: PencilEdit01Icon, onSelect: () => router.push(`/forms/${form.id}`) },
                { key: "delete", label: "Eliminar formulario", icon: Delete01Icon, tone: "danger", onSelect: () => handleDelete(form.id, form.name) },
              ]}
            />
          </div>
        </div>
      </div>
    );
  };

  const active = forms.filter((f) => f.isActive).length;

  return (
    <>
      <main className="crm-mobile-bottom-clearance flex-1 min-h-0 overflow-x-hidden overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
        <Enter index={0}>
          <PageHeader
            title="Formularios"
            subtitle={isLoading ? "Cargando formularios…" : `${active} activos · formularios embebibles para capturar leads desde tu sitio web`}
            actions={
              <button type="button" onClick={openCreate} className={primaryAction}>
                <HugeiconsIcon icon={Add01Icon} size={16} />
                <ShortLabel verb="Crear" noun="formulario" />
              </button>
            }
          />
        </Enter>

        <Enter index={1}>
          <section className="overflow-hidden rounded-surface border border-line bg-surface-elevated">
            {isLoading ? (
              <Skeleton shape="rows" count={4} label="Cargando formularios" />
            ) : loadError && forms.length === 0 ? (
              <ErrorState title="No se pudieron cargar los formularios" onRetry={() => { setIsLoading(true); fetchForms(); }} />
            ) : (
              <DataList
                label="Formularios"
                rows={displayed}
                getKey={(f) => f.id}
                renderRow={renderForm}
                empty={
                  activeFilters.status ? (
                    <EmptyState title="Sin resultados" body="Prueba con otro filtro." />
                  ) : (
                    <EmptyState
                      title="No hay formularios"
                      body="Crea tu primer formulario para capturar leads."
                      action={
                        <button type="button" onClick={openCreate} className={primaryAction}>
                          <HugeiconsIcon icon={Add01Icon} size={16} />
                          Crear formulario
                        </button>
                      }
                    />
                  )
                }
              />
            )}
          </section>
        </Enter>
      </main>

      {/* Crear formulario: lo esencial arriba (nombre y empresa); proyecto y descripción plegados. Al crear abre el constructor.
          Hoja desde abajo en el móvil y centrado en escritorio; portal y z-[80] para no volverse pantalla completa. */}
      {isModalOpen && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-brand-obsidian/35 sm:items-center sm:p-4" onClick={closeCreate}>
          <div
            ref={createDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-form-title"
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92dvh] w-full flex-col rounded-t-surface border border-line bg-surface-elevated shadow-overlay sm:max-w-md sm:rounded-surface"
          >
            <div className="flex shrink-0 items-start justify-between gap-3 px-5 pt-5">
              <div className="min-w-0">
                <h2 id="create-form-title" className="text-base font-semibold text-text-primary">Nuevo formulario</h2>
                <p className="mt-1 text-sm text-text-secondary">Ponle nombre; los campos los eliges después en el constructor.</p>
              </div>
              <button type="button" onClick={closeCreate} aria-label="Cerrar" className="-mr-2 -mt-2 flex size-11 shrink-0 items-center justify-center rounded-full text-text-secondary hover:bg-nav-hover hover:text-text-primary lg:size-10">
                <HugeiconsIcon icon={Cancel01Icon} size={16} aria-hidden="true" />
              </button>
            </div>
            <form id="createForm" onSubmit={handleCreateForm} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-4 pb-1">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="form-name" className="text-xs font-semibold text-text-secondary">Nombre</label>
                <input id="form-name" type="text" required autoFocus maxLength={100} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ej. Solicita información" autoComplete="off" className={`${inputCls} max-sm:text-base`} />
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor="form-company" className="text-xs font-semibold text-text-secondary">Empresa que recibe los leads</label>
                <select id="form-company" required value={companyId} onChange={(e) => setCompanyId(e.target.value)} className={`${inputCls} max-sm:text-base`}>
                  <option value="" disabled>Elige una empresa</option>
                  {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              {showMoreCreate || projectId || description ? (
                <>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="form-project" className="text-xs font-semibold text-text-secondary">Proyecto <span className="font-normal">(opcional)</span></label>
                    <select id="form-project" value={projectId} onChange={(e) => setProjectId(e.target.value)} className={`${inputCls} max-sm:text-base`}>
                      <option value="">Sin proyecto</option>
                      {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="form-description" className="text-xs font-semibold text-text-secondary">Descripción interna <span className="font-normal">(opcional)</span></label>
                    <textarea id="form-description" rows={2} maxLength={200} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Para qué es y dónde se usa" className={`${inputCls} resize-none max-sm:text-base`} />
                  </div>
                </>
              ) : (
                <button type="button" onClick={() => setShowMoreCreate(true)} className="-mx-2 inline-flex min-h-11 items-center gap-1.5 self-start rounded-control px-2 text-sm font-semibold text-text-secondary-strong hover:bg-nav-hover hover:text-text-primary lg:min-h-10">
                  <HugeiconsIcon icon={ArrowDown01Icon} size={14} aria-hidden="true" />
                  Proyecto y descripción
                </button>
              )}
            </form>
            <div className="mt-4 flex shrink-0 gap-2 border-t border-line px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:justify-end">
              <button type="button" onClick={closeCreate} className="min-h-11 flex-1 rounded-control px-4 text-sm font-medium text-text-secondary-strong hover:bg-nav-hover sm:flex-none lg:min-h-10">Cancelar</button>
              <button type="submit" form="createForm" disabled={isSubmitting || !name.trim() || !companyId} className={`${primaryAction} flex-1 sm:flex-none`}>{isSubmitting ? "Creando…" : "Crear y editar"}</button>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {isContactsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-brand-obsidian/35 p-4">
          <div ref={contactsDialogRef} role="dialog" aria-modal="true" aria-labelledby="form-contacts-title" className={`${dialogShell} flex max-h-[80vh] max-w-2xl flex-col overflow-hidden`}>
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-6 py-4">
              <div className="min-w-0">
                <h2 id="form-contacts-title" className="text-base font-semibold text-text-primary">Registrados</h2>
                <p className="truncate text-sm text-text-secondary">Últimos registros en {selectedFormForContacts?.name}</p>
              </div>
              <button type="button" onClick={() => setIsContactsModalOpen(false)} aria-label="Cerrar" className={iconAction}>
                <HugeiconsIcon icon={Cancel01Icon} size={20} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto">
              {isLoadingContacts ? (
                <Skeleton shape="rows" count={3} label="Cargando registrados" />
              ) : (
                <DataList
                  label="Registrados del formulario"
                  rows={formContacts}
                  getKey={(c) => c.id || `${c.firstName}-${c.createdAt}`}
                  empty={<EmptyState title="Sin leads registrados" body="Nadie ha llenado este formulario aún." />}
                  renderRow={(contact) => {
                    const extraFieldsBody = contact.tasks?.[0]?.description;
                    const variantName = contact.sourceVariant?.name;
                    return (
                      <div className="flex w-full min-w-0 flex-col gap-2 py-2">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-text-primary">{contact.firstName} {contact.lastName || ""}</p>
                              {variantName && (
                                <span className="inline-flex h-6 items-center gap-1 rounded-full bg-amber-50 px-2 text-xs font-semibold text-amber-800">
                                  <HugeiconsIcon icon={Tag01Icon} size={12} /> {variantName}
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-text-secondary">
                              {contact.email && (
                                <span className="flex items-center gap-1"><HugeiconsIcon icon={Mail01Icon} size={14} /> {contact.email}</span>
                              )}
                              {contact.phone && (
                                <span className="flex items-center gap-1"><HugeiconsIcon icon={CallIcon} size={14} /> {contact.phone}</span>
                              )}
                            </div>
                          </div>
                          <span className="shrink-0 rounded-full bg-surface-sidebar px-2 py-0.5 text-xs font-semibold tabular-nums text-text-secondary">
                            {new Date(contact.createdAt).toLocaleDateString("es-MX")}
                          </span>
                        </div>
                        {extraFieldsBody && extraFieldsBody !== "No additional fields provided." && (
                          <div className="whitespace-pre-line rounded-control border border-line bg-surface-sidebar p-3 text-xs text-text-secondary">{extraFieldsBody}</div>
                        )}
                      </div>
                    );
                  }}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
