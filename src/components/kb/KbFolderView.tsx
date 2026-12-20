"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import PageIcon from "@/src/components/kb/PageIcon";
import KbIconPicker from "@/src/components/kb/KbIconPicker";
import KbFolderPdfExportModal from "@/src/components/kb/KbFolderPdfExportModal";
import { KbCreateMenu, KbItemMenu } from "@/src/components/kb/KbMobileMenus";
import type { KbFolderStats } from "@/src/lib/kb-folder-stats";
import type { KbIconSelection } from "@/src/lib/kb-icons";
import { useOptionalKbContext } from "@/src/context/KbContext";
import { Button } from "@/src/components/ui";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, ArrowRight01Icon, Download01Icon, FolderAddIcon } from "@hugeicons/core-free-icons";

export interface KbTreeNodeDto {
  id: string;
  title: string;
  emoji: string | null;
  iconColor: string | null;
  iconBg: string | null;
  isFolder: boolean;
  isPublished: boolean;
  updatedAt: string;
  children: KbTreeNodeDto[];
}

interface ChildRow {
  id: string;
  title: string;
  emoji: string | null;
  iconColor: string | null;
  iconBg: string | null;
  isFolder: boolean;
  isPublished: boolean;
  updatedAt: string | Date;
  _count?: { children: number };
}

interface Props {
  folderId: string;
  title: string;
  emoji: string;
  iconColor: string | null;
  iconBg: string | null;
  folderStats: KbFolderStats;
  childRows: ChildRow[];
  tree: KbTreeNodeDto[];
  ancestors?: Array<{ id: string; title: string }>;
  onTitleChange: (title: string) => void;
  onIconChange: (selection: KbIconSelection) => void;
  onRefresh: () => void;
}

function timeAgo(date: string | Date) {
  const diff = (Date.now() - new Date(date).getTime()) / 1000;
  if (diff < 60) return "hace un momento";
  if (diff < 3600) return `hace ${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `hace ${Math.floor(diff / 3600)}h`;
  if (diff < 604800) return `hace ${Math.floor(diff / 86400)}d`;
  return new Date(date).toLocaleDateString("es-MX", { day: "2-digit", month: "short" });
}

/** Todas las páginas (no carpetas) de la carpeta, a cualquier nivel. */
function flattenDocs(nodes: KbTreeNodeDto[]): KbTreeNodeDto[] {
  return nodes.flatMap((node) => (node.isFolder ? [] : [node]).concat(flattenDocs(node.children)));
}

export default function KbFolderView({
  folderId,
  title,
  emoji,
  iconColor,
  iconBg,
  folderStats,
  childRows,
  tree,
  ancestors = [],
  onTitleChange,
  onIconChange,
  onRefresh,
}: Props) {
  const router = useRouter();
  const kb = useOptionalKbContext();
  const [showPicker, setShowPicker] = useState(false);
  const [creating, setCreating] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);

  const createChild = async (isFolder: boolean) => {
    setCreating(true);
    try {
      const res = await fetch("/api/kb", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: isFolder ? "Nueva carpeta" : "Sin título",
          parentId: folderId,
          isFolder,
        }),
      });
      if (res.ok) {
        const page = await res.json();
        onRefresh();
        await kb?.syncTree({ type: "create", parentId: folderId });
        if (!isFolder) router.push(`/kb/${page.id}`);
      }
    } finally {
      setCreating(false);
    }
  };

  // Lo último que se tocó dentro de la carpeta, a cualquier nivel.
  // Con pocas páginas repetiría la lista de abajo, así que solo sale desde 5.
  const allDocs = flattenDocs(tree);
  const recent = (allDocs.length >= 5 ? allDocs : [])
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 4);
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

  return (
    <div className="py-6 space-y-8" style={{ paddingLeft: "max(40px, calc((100% - 740px) / 2))", paddingRight: "max(40px, calc((100% - 740px) / 2))" }}>
      <div className="flex items-center gap-2 lg:hidden">
        <p className="min-w-0 flex-1 truncate text-sm font-semibold text-text-primary">
          <Link href="/kb" className="inline-flex min-h-11 items-center hover:underline">Inicio Docs</Link>
          {ancestors.map((ancestor) => (
            <span key={ancestor.id}>
              <span className="font-normal text-text-secondary"> / </span>
              <Link href={`/kb/${ancestor.id}`} className="inline-flex min-h-11 items-center hover:underline">{ancestor.title || "Sin título"}</Link>
            </span>
          ))}
          <span className="font-normal text-text-secondary"> / </span>
          {title || "Sin título"}
        </p>
        <KbCreateMenu disabled={creating} onCreate={(folder) => void createChild(folder)} />
      </div>

      {/* Header */}
      <div className="flex flex-wrap items-start gap-4">
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setShowPicker((v) => !v)}
            className="flex size-11 items-center justify-center rounded-control hover:opacity-80 transition-opacity"
            title="Cambiar icono y colores"
            aria-label="Cambiar icono y colores"
          >
            <PageIcon emoji={emoji} iconColor={iconColor} iconBg={iconBg} isFolder size={28} block />
          </button>
          {showPicker && (
            <KbIconPicker
              currentEmoji={emoji}
              currentIconColor={iconColor}
              currentIconBg={iconBg}
              onSelect={(s) => { onIconChange(s); setShowPicker(false); }}
              onClose={() => setShowPicker(false)}
            />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <input
            type="text"
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder="Nombre de carpeta"
            aria-label="Nombre de la carpeta"
            className="min-h-11 w-full text-3xl font-bold text-text-primary bg-transparent border-none outline-none placeholder:text-text-secondary leading-tight"
          />
          {/* Las cifras caben en una línea: sin tarjetas ni gráficas. */}
          <p className="mt-1 text-sm text-text-secondary">
            {plural(folderStats.totalPages, "página", "páginas")}
            {folderStats.directFolders > 0 && ` · ${plural(folderStats.directFolders, "subcarpeta", "subcarpetas")}`}
            {folderStats.draftPages > 0 && ` · ${plural(folderStats.draftPages, "borrador", "borradores")}`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5 max-lg:hidden">
          {folderStats.totalPages > 0 && (
            <button
              type="button"
              onClick={() => setPdfModalOpen(true)}
              title="Exportar PDF"
              aria-label="Exportar PDF"
              className="flex size-10 items-center justify-center rounded-control text-text-secondary-strong outline-none transition-colors hover:bg-nav-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus"
            >
              <HugeiconsIcon icon={Download01Icon} size={17} />
            </button>
          )}
          <button
            type="button"
            disabled={creating}
            onClick={() => createChild(true)}
            title="Nueva carpeta"
            aria-label="Nueva carpeta"
            className="flex size-10 items-center justify-center rounded-control text-text-secondary-strong outline-none transition-colors hover:bg-nav-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-50"
          >
            <HugeiconsIcon icon={FolderAddIcon} size={17} />
          </button>
          <Button type="button" disabled={creating} onClick={() => createChild(false)}>
            <HugeiconsIcon icon={Add01Icon} size={14} /> Nueva página
          </Button>
        </div>
        {folderStats.totalPages > 0 && (
          <button
            type="button"
            onClick={() => setPdfModalOpen(true)}
            className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-control bg-surface-sidebar px-3 text-sm font-medium text-text-primary hover:bg-nav-hover lg:hidden"
          >
            <HugeiconsIcon icon={Download01Icon} size={14} /> Exportar PDF
          </button>
        )}
      </div>

      {recent.length > 0 && (
        <section aria-labelledby="kb-folder-recientes">
          <h2 id="kb-folder-recientes" className="mb-2.5 text-sm font-semibold text-text-secondary-strong">Recientes</h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {recent.map((page) => (
              <Link
                key={page.id}
                href={`/kb/${page.id}`}
                className="crm-lift flex min-h-28 flex-col rounded-surface border border-line bg-surface-elevated p-4 outline-none transition-[box-shadow,transform] duration-200 hover:shadow-[0_6px_20px_-10px_rgb(0_0_0/0.18)] focus-visible:ring-2 focus-visible:ring-focus motion-reduce:transition-none max-lg:[&:nth-child(n+3)]:hidden lg:min-h-32"
              >
                <PageIcon emoji={page.emoji} iconColor={page.iconColor} iconBg={page.iconBg} isFolder={false} size={18} block />
                <span className="mt-auto line-clamp-2 pt-4 text-sm font-semibold leading-snug text-text-primary">{page.title || "Sin título"}</span>
                <span className="mt-1 text-xs text-text-secondary">{timeAgo(page.updatedAt)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="kb-folder-contenido" className="overflow-hidden rounded-surface border border-line bg-surface-elevated">
        <header className="flex min-h-14 items-center gap-2 border-b border-line px-4 sm:px-5">
          <h2 id="kb-folder-contenido" className="text-base font-semibold text-text-primary">En esta carpeta</h2>
          <span className="rounded-full bg-surface-sidebar px-2 py-0.5 text-xs font-semibold tabular-nums text-text-secondary">{childRows.length}</span>
        </header>
        {childRows.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-text-secondary">Esta carpeta está vacía. Crea una página o una subcarpeta.</p>
        ) : (
          <ul className="divide-y divide-line">
            {childRows.map((c) => (
              <li key={c.id} className="flex items-center gap-1 pr-2">
                <Link
                  href={`/kb/${c.id}`}
                  className="group flex min-h-14 min-w-0 flex-1 items-center gap-3.5 px-4 py-2 outline-none transition-colors hover:bg-nav-hover focus-visible:bg-nav-hover sm:px-5"
                >
                  <PageIcon emoji={c.emoji} iconColor={c.iconColor} iconBg={c.iconBg} isFolder={c.isFolder} size={16} block />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-text-primary">{c.title || "Sin título"}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-text-secondary">
                      {c.isFolder && <span>Carpeta</span>}
                      <span>{timeAgo(c.updatedAt)}</span>
                      {c._count?.children ? <span>{plural(c._count.children, c.isFolder ? "página" : "subpágina", c.isFolder ? "páginas" : "subpáginas")}</span> : null}
                      {/* Solo se marca la excepción: lo publicado es lo normal. */}
                      {!c.isFolder && !c.isPublished && <span className="text-text-secondary-strong">Borrador</span>}
                    </span>
                  </span>
                  <HugeiconsIcon icon={ArrowRight01Icon} size={16} className="hidden shrink-0 text-text-secondary opacity-0 transition-opacity duration-150 group-hover:opacity-100 lg:block" />
                </Link>
                <div className="lg:hidden">
                  <KbItemMenu id={c.id} title={c.title} parentId={folderId} isFolder={c.isFolder} onChanged={onRefresh} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <KbFolderPdfExportModal
        open={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        folderTitle={title}
        tree={tree}
      />
    </div>
  );
}
