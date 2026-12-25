"use client";

import Link from "next/link";
import PageIcon from "@/src/components/kb/PageIcon";
import { KbItemMenu } from "@/src/components/kb/KbItemMenu";
import { kbTimeAgo } from "@/src/lib/kb-time";

export type KbRowData = {
  id: string;
  title: string;
  emoji: string | null;
  iconColor: string | null;
  iconBg: string | null;
  isFolder: boolean;
  isPublished: boolean;
  parentId: string | null;
  updatedAt: string;
  childCount: number;
  /** Sugerencias de clientes por revisar. */
  pendingCount?: number;
};

/** Fila de una página o carpeta: igual en el inicio, en los resultados y dentro de una carpeta. */
export function KbRow({ page, location, shared, snippet }: { page: KbRowData; location?: string; shared: boolean; snippet?: string }) {
  return (
    <div className="flex w-full min-w-0 items-center gap-1">
      <Link href={`/kb/${page.id}`} className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-control outline-none hover:[&_[data-title]]:underline focus-visible:ring-2 focus-visible:ring-focus">
        <PageIcon emoji={page.emoji} iconColor={page.iconColor} iconBg={page.iconBg} isFolder={page.isFolder} size={16} block className="shrink-0" />
        <span className="min-w-0 flex-1">
          <span data-title className="block truncate text-sm font-medium text-text-primary underline-offset-2">{page.title || "Sin título"}</span>
          {snippet && <span className="mt-0.5 line-clamp-2 block text-sm text-text-secondary-strong">{snippet}</span>}
          <span className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-2.5 text-xs text-text-secondary">
            {location && <span className="max-w-full truncate" title={location}>{location}</span>}
            <span>{kbTimeAgo(page.updatedAt)}</span>
            {page.childCount > 0 && <span>{page.childCount} dentro</span>}
            {Boolean(page.pendingCount) && <span className="font-medium text-warning">{page.pendingCount} {page.pendingCount === 1 ? "sugerencia" : "sugerencias"} por revisar</span>}
            {shared && <span className="font-medium text-success">Compartida</span>}
            {!page.isFolder && page.isPublished && <span className="font-medium text-text-secondary-strong">Lista</span>}
          </span>
        </span>
      </Link>
      <KbItemMenu page={{ id: page.id, title: page.title, parentId: page.parentId, isFolder: page.isFolder, childCount: page.childCount }} />
    </div>
  );
}

/** Lo último que se tocó. En el teléfono salen dos; en escritorio, cuatro. */
export function KbRecents({ id, pages }: { id: string; pages: Array<KbRowData & { location?: string }> }) {
  if (pages.length === 0) return null;
  return (
    <section aria-labelledby={id} className="mb-6">
      <h2 id={id} className="mb-2.5 text-sm font-semibold text-text-secondary-strong">Recientes</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {pages.slice(0, 4).map((page) => (
          <Link
            key={page.id}
            href={`/kb/${page.id}`}
            className="flex min-h-28 min-w-0 flex-col rounded-surface border border-line bg-surface-elevated p-4 outline-none transition-colors hover:border-text-secondary/50 focus-visible:ring-2 focus-visible:ring-focus motion-reduce:transition-none max-lg:[&:nth-child(n+3)]:hidden"
          >
            <PageIcon emoji={page.emoji} iconColor={page.iconColor} iconBg={page.iconBg} isFolder={false} size={18} block />
            <span className="mt-auto line-clamp-2 pt-3 text-sm font-semibold leading-snug text-text-primary [overflow-wrap:anywhere]">{page.title || "Sin título"}</span>
            {page.location && <span className="mt-1 truncate text-xs text-text-secondary">{page.location}</span>}
            <span className="mt-0.5 text-xs text-text-secondary">{kbTimeAgo(page.updatedAt)}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
