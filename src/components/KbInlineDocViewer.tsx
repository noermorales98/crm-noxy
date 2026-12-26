"use client";

import { useState } from "react";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import KbMarkdown from "@/src/components/kb/KbMarkdown";
import PageIcon from "@/src/components/kb/PageIcon";
import { DataList, EmptyState, ErrorState, Skeleton } from "@/src/components/ui";
import { useLoad } from "@/src/hooks/useLoad";
import type { KbMarkdownThemeId } from "@/src/lib/kb-markdown-themes";

type Child = { id: string; title: string; emoji: string | null; iconColor: string | null; iconBg: string | null; isFolder: boolean; _count: { children: number } };
type Page = Omit<Child, "_count"> & { content: string | null; markdownTheme: string | null; children: Child[] };
type Crumb = { id: string; title: string };

const STEP = "inline-flex min-h-11 min-w-0 max-w-40 items-center rounded-control px-1.5 font-medium text-text-secondary-strong hover:text-text-primary hover:underline lg:min-h-8";

/** Lee un doc o recorre una carpeta sin salir del proyecto. Para editar se va a Docs. */
export default function KbInlineDocViewer({ initialPageId, onClose }: { initialPageId: string; onClose: () => void }) {
  const [crumbs, setCrumbs] = useState<Crumb[]>([]);
  const [currentId, setCurrentId] = useState(initialPageId);
  const { data: page, error, loading, retry } = useLoad<Page>("abrir este documento", `/api/kb/${currentId}`);

  const openChild = (child: Child) => {
    if (!page) return;
    setCrumbs((previous) => [...previous, { id: page.id, title: page.title }]);
    setCurrentId(child.id);
  };
  const jumpTo = (index: number) => {
    setCurrentId(crumbs[index].id);
    setCrumbs((previous) => previous.slice(0, index));
  };

  return (
    <section aria-label={page?.title ?? "Documento"} className="rounded-surface border border-line bg-surface-elevated">
      <div className="flex min-h-12 items-center justify-between gap-3 border-b border-line px-2 sm:px-3.5">
        <nav aria-label="Dónde estás en Docs" className="flex min-w-0 flex-wrap items-center text-sm">
          <button type="button" autoFocus onClick={onClose} className={`${STEP} gap-1`}>
            <HugeiconsIcon icon={ArrowLeft01Icon} size={16} aria-hidden="true" />
            Docs del proyecto
          </button>
          {crumbs.map((crumb, index) => (
            <span key={crumb.id} className="flex min-w-0 items-center text-text-secondary">
              <span aria-hidden="true">/</span>
              <button type="button" onClick={() => jumpTo(index)} className={STEP}><span className="truncate">{crumb.title}</span></button>
            </span>
          ))}
        </nav>
        {page && (
          <Link href={`/kb/${page.id}`} className="inline-flex min-h-11 lg:min-h-10 shrink-0 items-center px-2 text-sm font-semibold text-action-ink hover:underline">
            Abrir en Docs
          </Link>
        )}
      </div>

      {loading ? (
        <Skeleton shape="rows" count={4} label="Abriendo documento" />
      ) : !page ? (
        <ErrorState title={error} onRetry={retry} />
      ) : (
        <>
          <h2 className="flex min-w-0 items-center gap-2 px-3.5 pt-4 text-lg font-semibold text-text-primary sm:px-5">
            <PageIcon emoji={page.emoji} iconColor={page.iconColor} iconBg={page.iconBg} isFolder={page.isFolder} size={20} />
            <span className="min-w-0 break-words">{page.title}</span>
          </h2>
          {page.isFolder ? (
            <DataList
              label={`Contenido de ${page.title}`}
              rows={page.children}
              getKey={(child) => child.id}
              empty={<EmptyState title="Esta carpeta está vacía" body="Ábrela en Docs para crear páginas dentro." />}
              renderRow={(child) => (
                <button type="button" onClick={() => openChild(child)} className="flex min-h-11 w-full min-w-0 items-center gap-2 text-left text-sm font-medium text-text-primary hover:underline">
                  <PageIcon emoji={child.emoji} iconColor={child.iconColor} iconBg={child.iconBg} isFolder={child.isFolder} size={16} />
                  <span className="min-w-0 flex-1 truncate">{child.title}</span>
                  {child.isFolder && child._count.children > 0 && (
                    <span className="shrink-0 text-xs font-normal tabular-nums text-text-secondary">
                      {child._count.children} <span className="sr-only">dentro</span>
                    </span>
                  )}
                </button>
              )}
            />
          ) : page.content?.trim() ? (
            <div className="px-3.5 py-4 sm:px-5">
              <KbMarkdown content={page.content} theme={(page.markdownTheme as KbMarkdownThemeId) ?? "minimal"} />
            </div>
          ) : (
            <EmptyState title="Este documento está en blanco" body="Ábrelo en Docs para escribir." />
          )}
        </>
      )}
    </section>
  );
}
