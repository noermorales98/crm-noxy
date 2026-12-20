"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useHeader } from "@/src/context/HeaderContext";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, ArrowRight01Icon, Folder01Icon } from "@hugeicons/core-free-icons";
import PageIcon from "@/src/components/kb/PageIcon";
import { KbItemMenu } from "@/src/components/kb/KbMobileMenus";
import { useOptionalKbContext } from "@/src/context/KbContext";
import { DataList, EmptyState, Enter, ErrorState, PageHeader, Skeleton } from "@/src/components/ui";
import { ShortLabel } from "@/src/components/ui/ShortLabel";

interface KbPage {
  id: string;
  title: string;
  emoji: string | null;
  iconColor: string | null;
  iconBg: string | null;
  parentId: string | null;
  isFolder: boolean;
  isPublished: boolean;
  updatedAt: string;
  _count: { children: number; relations: number };
}

const primaryAction =
  "crm-press inline-flex min-h-11 items-center justify-center gap-2 rounded-control bg-action-primary px-4 text-sm font-semibold text-action-primary-foreground hover:bg-action-secondary disabled:opacity-50 lg:min-h-10";
const secondaryAction =
  "crm-press inline-flex min-h-11 items-center justify-center gap-2 rounded-control border border-line bg-surface-elevated px-4 text-sm font-semibold text-text-primary hover:bg-surface-sidebar disabled:opacity-50 lg:min-h-10";

function timeAgo(date: string) {
  const diff = (Date.now() - new Date(date).getTime()) / 1000;
  if (diff < 60) return "hace un momento";
  if (diff < 3600) return `hace ${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `hace ${Math.floor(diff / 3600)}h`;
  if (diff < 604800) return `hace ${Math.floor(diff / 86400)}d`;
  return new Date(date).toLocaleDateString("es-MX", { day: "2-digit", month: "short" });
}

export default function KbHomePage() {
  const router = useRouter();
  const kb = useOptionalKbContext();
  const { setConfig, resetState } = useHeader();
  const [pages, setPages] = useState<KbPage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    setConfig({ title: "Knowledge Base", pageHeader: true });
    return () => resetState();
  }, []); // eslint-disable-line

  const loadPages = useCallback(
    () =>
      fetch("/api/kb?all=true")
        .then(async (res) => {
          if (res.ok) setPages(await res.json());
          else setLoadError(true);
        })
        .catch(() => setLoadError(true))
        .then(() => setLoading(false)),
    [],
  );

  const fetchPages = useCallback(() => {
    setLoading(true);
    setLoadError(false);
    return loadPages();
  }, [loadPages]);

  // La carga inicial parte de loading=true / loadError=false, no hace falta re-marcarlos.
  useEffect(() => { void loadPages(); }, [loadPages]);

  const createPage = async (isFolder = false) => {
    setCreating(true);
    const res = await fetch("/api/kb", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: isFolder ? "Nueva carpeta" : "Sin título", isFolder }),
    });
    if (res.ok) {
      const page = await res.json();
      await kb?.syncTree({ type: "create", parentId: null });
      if (!isFolder) router.push(`/kb/${page.id}`);
      else fetchPages();
    }
    setCreating(false);
  };

  const rootPages = pages.filter((page) => !page.parentId);
  const docs = pages.filter((p) => !p.isFolder);
  // Lo último que se tocó: en una herramienta de documentos importa más volver que contar.
  const recent = [...docs].sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()).slice(0, 4);

  const createActions = (
    <>
      <button type="button" onClick={() => createPage(true)} disabled={creating} className={secondaryAction}>
        <HugeiconsIcon icon={Folder01Icon} size={16} />
        Nueva carpeta
      </button>
      <button type="button" onClick={() => createPage(false)} disabled={creating} className={primaryAction}>
        <HugeiconsIcon icon={Add01Icon} size={16} />
        <ShortLabel verb="Nueva" noun="página" />
      </button>
    </>
  );

  const empty = (
    <EmptyState
      title="Tu knowledge base está vacío"
      body="Crea tu primera página para documentar procesos, guías y más."
      action={<div className="flex flex-wrap justify-center gap-2">{createActions}</div>}
    />
  );

  const renderPage = (page: KbPage, withMenu: boolean) => (
    <div className="flex w-full min-w-0 items-center gap-2">
      <Link href={`/kb/${page.id}`} className="group flex min-h-14 min-w-0 flex-1 items-center gap-3.5 rounded-control py-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-ink">
        <PageIcon emoji={page.emoji} iconColor={page.iconColor} iconBg={page.iconBg} isFolder={page.isFolder} size={16} block className="shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-text-primary">{page.title || "Sin título"}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-text-secondary">
            {page.isFolder && <span>Carpeta</span>}
            <span>{timeAgo(page.updatedAt)}</span>
            {page._count.children > 0 && (
              <span>
                {page._count.children} {page.isFolder ? "página" : "subpágina"}{page._count.children > 1 ? "s" : ""}
              </span>
            )}
            {/* Solo se marca la excepción: lo publicado es lo normal y no lleva etiqueta. */}
            {!page.isFolder && !page.isPublished && <span className="text-text-secondary-strong">Borrador</span>}
            {!page.isFolder && page._count.relations > 0 && (
              <span>
                {page._count.relations} relación{page._count.relations > 1 ? "es" : ""}
              </span>
            )}
          </span>
        </span>
        <HugeiconsIcon icon={ArrowRight01Icon} size={16} className="hidden shrink-0 text-text-secondary opacity-0 transition-opacity duration-150 group-hover:opacity-100 sm:block" />
      </Link>
      {withMenu && (
        <KbItemMenu id={page.id} title={page.title} parentId={null} isFolder={page.isFolder} onChanged={() => void fetchPages()} />
      )}
    </div>
  );

  return (
    <main className="crm-mobile-bottom-clearance min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
      <Enter index={0}>
        <PageHeader
          title="Docs"
          subtitle="Documentación, guías y notas del equipo"
          actions={
            <>
              {/* En escritorio las carpetas se crean desde el «+» de Docs en la barra lateral. */}
              <button type="button" onClick={() => createPage(true)} disabled={creating} className={`${secondaryAction} lg:hidden`}>
                <HugeiconsIcon icon={Folder01Icon} size={16} />
                Nueva carpeta
              </button>
              <button type="button" onClick={() => createPage(false)} disabled={creating} className={primaryAction}>
                <HugeiconsIcon icon={Add01Icon} size={16} />
                <ShortLabel verb="Nueva" noun="página" />
              </button>
            </>
          }
        />
      </Enter>

      {recent.length > 0 && (
        <Enter index={1}>
          <section aria-labelledby="kb-recientes" className="mb-6">
            <h2 id="kb-recientes" className="mb-2.5 text-sm font-semibold text-text-secondary-strong">Recientes</h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {recent.map((page) => (
                <Link
                  key={page.id}
                  href={`/kb/${page.id}`}
                  className="crm-lift group flex min-h-28 flex-col rounded-surface max-lg:[&:nth-child(n+3)]:hidden lg:min-h-32 border border-line bg-surface-elevated p-4 outline-none transition-[box-shadow,transform] duration-200 hover:shadow-[0_6px_20px_-10px_rgb(0_0_0/0.18)] focus-visible:ring-2 focus-visible:ring-focus motion-reduce:transition-none"
                >
                  <PageIcon emoji={page.emoji} iconColor={page.iconColor} iconBg={page.iconBg} isFolder={false} size={18} block />
                  <span className="mt-auto line-clamp-2 pt-4 text-sm font-semibold leading-snug text-text-primary">{page.title || "Sin título"}</span>
                  <span className="mt-1 text-xs text-text-secondary">{timeAgo(page.updatedAt)}</span>
                </Link>
              ))}
            </div>
          </section>
        </Enter>
      )}

      <Enter index={2}>
        <section className="overflow-hidden rounded-surface border border-line bg-surface-elevated">
          <header className="flex min-h-14 items-center gap-2 border-b border-line px-4 sm:px-5">
            <h2 className="text-base font-semibold text-text-primary">
              <span className="lg:hidden">Inicio Docs</span>
              <span className="hidden lg:inline">Todas las páginas</span>
            </h2>
            <span className="rounded-full bg-surface-sidebar px-2 py-0.5 text-xs font-semibold tabular-nums text-text-secondary">
              <span className="lg:hidden">{rootPages.length}</span>
              <span className="hidden lg:inline">{pages.length}</span>
            </span>
          </header>
          {loading && pages.length === 0 ? (
            <Skeleton shape="rows" count={4} label="Cargando páginas" />
          ) : loadError && pages.length === 0 ? (
            <ErrorState title="No se pudieron cargar las páginas" onRetry={() => void fetchPages()} />
          ) : (
            <>
              {/* Móvil: páginas raíz con su menú de acciones (en escritorio, el árbol de la sidebar). */}
              <div className="lg:hidden">
                <DataList
                  label="Inicio Docs"
                  rows={rootPages}
                  getKey={(p) => p.id}
                  renderRow={(p) => renderPage(p, true)}
                  empty={pages.length > 0 ? <EmptyState title="Inicio Docs está vacío" body="Las páginas existentes están dentro de carpetas." /> : empty}
                />
              </div>
              <div className="hidden lg:block">
                <DataList label="Páginas y carpetas" rows={pages} getKey={(p) => p.id} renderRow={(p) => renderPage(p, false)} empty={empty} />
              </div>
            </>
          )}
        </section>
      </Enter>
    </main>
  );
}
