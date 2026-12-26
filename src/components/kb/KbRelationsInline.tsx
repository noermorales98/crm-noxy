"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import {
  Add01Icon, Briefcase01Icon, Building04Icon, Calendar01Icon, Cancel01Icon, File01Icon, FolderKanbanIcon, Link01Icon, User02Icon, UserMultipleIcon,
} from "@hugeicons/core-free-icons";
import { KbDialog } from "@/src/components/kb/KbDialog";
import { ErrorState, Skeleton } from "@/src/components/ui";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useToast } from "@/src/context/ToastContext";
import { hasPermission } from "@/src/lib/permissions";
import { kbRequest } from "@/src/lib/kb-client";
import { displayRelationLabel, publicLinkQuestion, relationAudience } from "@/src/lib/kb-relations";
import { getMarkdownTheme, themeCssVars, type KbMarkdownThemeId } from "@/src/lib/kb-markdown-themes";

type KbRelationType = "PROJECT" | "FORM" | "CLIENT" | "COMPANY" | "APPOINTMENT_TYPE" | "CONTACT" | "DEAL";

type SearchResult = { id: string; label: string; subtitle?: string; type: KbRelationType; typeLabel: string };

export interface KbRelation {
  id: string;
  entityType: string;
  entityId: string;
  entityLabel: string;
  createdAt: string;
}

/** Empresas y tipos de cita no tienen ficha propia: el enlace lleva a su lista. */
const ENTITY: Record<KbRelationType, { label: string; icon: IconSvgElement; href: (id: string) => string }> = {
  DEAL: { label: "Deal", icon: Briefcase01Icon, href: (id) => `/pipeline/${id}` },
  CONTACT: { label: "Contacto", icon: User02Icon, href: (id) => `/contacts/${id}` },
  PROJECT: { label: "Proyecto", icon: FolderKanbanIcon, href: (id) => `/projects/${id}` },
  CLIENT: { label: "Cliente", icon: UserMultipleIcon, href: (id) => `/pipeline/clientes/${id}` },
  COMPANY: { label: "Empresa", icon: Building04Icon, href: () => "/companies" },
  FORM: { label: "Formulario", icon: File01Icon, href: (id) => `/forms/${id}` },
  APPOINTMENT_TYPE: { label: "Tipo de cita", icon: Calendar01Icon, href: () => "/appointment-types" },
};
const TYPES = Object.keys(ENTITY) as KbRelationType[];

function AddRelationDialog({ pageId, onAdded, onClose }: { pageId: string; onAdded: (relation: KbRelation) => void; onClose: () => void }) {
  const id = useId();
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const [query, setQuery] = useState("");
  const [type, setType] = useState<KbRelationType | "">("");
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [adding, setAdding] = useState<string | null>(null);

  useEffect(() => {
    let stale = false;
    const timer = setTimeout(async () => {
      const params = new URLSearchParams({ q: query.trim(), ...(type ? { type } : {}) });
      const result = await kbRequest<SearchResult[]>(`/api/kb/search-entities?${params}`, "No se pudo buscar");
      if (stale) return;
      if (result.ok) setResults(result.data);
      setFailed(!result.ok);
    }, 250);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query, type, attempt]);

  const add = async (item: SearchResult) => {
    setAdding(item.id);
    const send = (acceptPublic: boolean) =>
      kbRequest<KbRelation>(`/api/kb/${pageId}/relations`, "No se agregó la relación", {
        method: "POST",
        body: { entityType: item.type, entityId: item.id, entityLabel: item.label, acceptPublic },
      });
    let result = await send(false);
    const audience = result.ok ? null : relationAudience(result.status, result.body);
    if (audience) {
      if (!(await confirm(publicLinkQuestion(audience)))) return setAdding(null);
      result = await send(true);
    }
    setAdding(null);
    if (!result.ok) return addToast(result.error, "error");
    onAdded(result.data);
    onClose();
  };

  return (
    <KbDialog open onClose={onClose} title="Relacionar con el CRM" description="La página quedará enlazada con la ficha que elijas.">
      <div className="mb-3 grid gap-3 sm:grid-cols-[1fr_auto]">
        <div>
          <label htmlFor={`${id}-q`} className="mb-1 block text-sm font-medium">Buscar</label>
          <input id={`${id}-q`} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Nombre" className="crm-input w-full" />
        </div>
        <div>
          <label htmlFor={`${id}-type`} className="mb-1 block text-sm font-medium">Tipo</label>
          <select id={`${id}-type`} value={type} onChange={(event) => setType(event.target.value as KbRelationType | "")} className="crm-input w-full">
            <option value="">Todos</option>
            {TYPES.map((key) => <option key={key} value={key}>{ENTITY[key].label}</option>)}
          </select>
        </div>
      </div>
      {failed ? (
        <ErrorState title="No se pudo buscar" onRetry={() => setAttempt((n) => n + 1)} />
      ) : !results ? (
        <Skeleton shape="rows" count={4} label="Buscando" />
      ) : results.length === 0 ? (
        <p className="py-6 text-center text-sm text-text-secondary">Nada con ese nombre.</p>
      ) : (
        <ul className="-mx-2">
          {results.map((item) => (
            <li key={`${item.type}-${item.id}`}>
              <button type="button" disabled={adding !== null} onClick={() => void add(item)} className="flex min-h-11 w-full items-center gap-3 rounded-control px-3 py-2 text-left outline-none hover:bg-nav-hover focus-visible:bg-nav-hover disabled:opacity-50">
                <HugeiconsIcon icon={ENTITY[item.type].icon} size={16} aria-hidden="true" className="shrink-0 text-text-secondary" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{item.label}</span>
                  <span className="block truncate text-xs text-text-secondary">{ENTITY[item.type].label}{item.subtitle ? ` · ${item.subtitle}` : ""}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </KbDialog>
  );
}

export default function KbRelationsInline({ pageId, initialRelations, appointmentId = null, markdownTheme = "minimal" }: { pageId: string; initialRelations: KbRelation[]; /** Cita de la que salió el documento. */ appointmentId?: string | null; markdownTheme?: KbMarkdownThemeId | string | null }) {
  const { addToast } = useToast();
  const { data: session } = useSession();
  const canAppointments = hasPermission(session?.role, session?.permissions, "crm");
  const [relations, setRelations] = useState(initialRelations);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const theme = getMarkdownTheme(markdownTheme);

  const add = (relation: KbRelation) => setRelations((prev) => (prev.some((item) => item.id === relation.id) ? prev : [...prev, relation]));

  const restore = async (relation: KbRelation) => {
    const result = await kbRequest<KbRelation>(`/api/kb/${pageId}/relations`, "No se recuperó la relación", {
      method: "POST",
      // Deshacer vuelve a como estaba: ya se veía desde fuera.
      body: { entityType: relation.entityType, entityId: relation.entityId, entityLabel: relation.entityLabel, acceptPublic: true },
    });
    if (result.ok) add(result.data);
    else addToast(result.error, "error");
  };
  const remove = async (relation: KbRelation) => {
    setRemoving(relation.id);
    const result = await kbRequest(`/api/kb/${pageId}/relations/${relation.id}`, "No se quitó la relación", { method: "DELETE" });
    setRemoving(null);
    if (!result.ok && result.status !== 404) return addToast(result.error, "error");
    setRelations((prev) => prev.filter((item) => item.id !== relation.id));
    addToast("Relación quitada", "info", { label: "Deshacer", onClick: () => void restore(relation) });
  };

  return (
    <div className={`kb-relations kb-relations--${theme.id} flex flex-wrap items-center gap-1.5`} style={theme.id === "minimal" ? undefined : themeCssVars(theme)}>
      {relations.map((relation) => {
        const entity = ENTITY[relation.entityType as KbRelationType];
        if (!entity) return null;
        const name = displayRelationLabel(relation.entityType, relation.entityLabel);
        return (
          <span key={relation.id} className="kb-relation-pill inline-flex max-w-full items-center rounded-full border border-line bg-surface-sidebar text-sm font-medium text-text-primary">
            <Link href={entity.href(relation.entityId)} title={`${entity.label}: ${name}`} className="flex min-h-11 min-w-0 items-center gap-1.5 rounded-l-full pl-3 pr-1 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-focus lg:min-h-8">
              <HugeiconsIcon icon={entity.icon} size={14} aria-hidden="true" className="shrink-0" />
              <span className="sr-only">{entity.label}: </span>
              <span className="max-w-48 truncate">{name}</span>
            </Link>
            <button
              type="button"
              disabled={removing === relation.id}
              onClick={() => void remove(relation)}
              aria-label={`Quitar la relación con ${name}`}
              title="Quitar relación"
              className="flex size-11 shrink-0 items-center justify-center rounded-full outline-none hover:opacity-70 focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-40 lg:size-8"
            >
              <HugeiconsIcon icon={Cancel01Icon} size={13} aria-hidden="true" />
            </button>
          </span>
        );
      })}
      {appointmentId && canAppointments && (
        <Link href={`/appointments/${appointmentId}`} className="kb-relation-pill inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface-sidebar px-3 text-sm font-medium text-text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-focus lg:min-h-8">
          <HugeiconsIcon icon={Calendar01Icon} size={14} aria-hidden="true" className="shrink-0" />
          Ver la cita
        </Link>
      )}
      <button
        type="button"
        onClick={() => setAdding(true)}
        className="flex min-h-11 items-center gap-1.5 rounded-control pr-2 text-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-focus lg:min-h-8"
      >
        <HugeiconsIcon icon={relations.length ? Add01Icon : Link01Icon} size={14} aria-hidden="true" />
        {relations.length ? "Agregar" : "Relacionar con el CRM"}
      </button>
      {adding && <AddRelationDialog pageId={pageId} onAdded={add} onClose={() => setAdding(false)} />}
    </div>
  );
}
