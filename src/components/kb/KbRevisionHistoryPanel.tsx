"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { KbDialog } from "@/src/components/kb/KbDialog";
import KbMarkdown from "@/src/components/kb/KbMarkdown";
import { Button, EmptyState, ErrorState, Skeleton } from "@/src/components/ui";
import { useConfirm } from "@/src/context/ConfirmContext";
import { kbRequest } from "@/src/lib/kb-client";
import { groupKbRevisions, type KbRevisionListItem } from "@/src/lib/kb-revision-groups";
import { getMarkdownTheme, type KbMarkdownThemeId } from "@/src/lib/kb-markdown-themes";

export type KbRevision = {
  id: string;
  title: string;
  emoji: string | null;
  iconColor: string | null;
  iconBg: string | null;
  content: string | null;
  markdownTheme: string;
  isPublished: boolean;
};

const when = (date: string) => new Date(date).toLocaleString("es-MX", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Historial: se elige una versión, se lee entera y solo entonces se restaura. */
export default function KbRevisionHistoryPanel({ pageId, onClose, onRestore }: { pageId: string; onClose: () => void; onRestore: (revision: KbRevision) => void }) {
  const { confirm } = useConfirm();
  const [revisions, setRevisions] = useState<KbRevisionListItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState<KbRevisionListItem | null>(null);
  const [detail, setDetail] = useState<KbRevision | null>(null);
  const [detailFailed, setDetailFailed] = useState(false);

  const load = useCallback(async () => {
    const result = await kbRequest<{ revisions: KbRevisionListItem[] }>(`/api/kb/${pageId}/revisions`, "No se pudo leer el historial");
    if (result.ok) setRevisions(result.data.revisions);
    setFailed(!result.ok);
  }, [pageId]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga de datos: el estado cambia al llegar la respuesta.
    void load();
  }, [load]);
  const groups = useMemo(() => groupKbRevisions(revisions ?? []), [revisions]);

  const asked = useRef("");
  const view = async (item: KbRevisionListItem) => {
    asked.current = item.id;
    setSelected(item);
    setDetail(null);
    setDetailFailed(false);
    const result = await kbRequest<KbRevision>(`/api/kb/${pageId}/revisions/${item.id}`, "No se pudo leer la versión");
    // Si ya se abrió otra versión, esta respuesta llega tarde: nunca se enseña ni se restaura la que no es.
    if (asked.current !== item.id) return;
    if (result.ok) setDetail(result.data);
    else setDetailFailed(true);
  };

  const restore = async () => {
    if (!detail || !selected) return;
    const ok = await confirm({
      title: "Restaurar esta versión",
      description: `La página volverá al texto del ${when(selected.createdAt)}. Lo que hay ahora queda en el historial.`,
      confirmText: "Restaurar",
    });
    if (ok) onRestore(detail);
  };

  const row = (item: KbRevisionListItem, isCurrent: boolean) => (
    <button
      type="button"
      onClick={() => void view(item)}
      className="block min-h-11 w-full rounded-control px-3 py-2.5 text-left outline-none hover:bg-nav-hover focus-visible:bg-nav-hover focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus"
    >
      <span className="flex flex-wrap items-baseline gap-x-2 text-sm">
        <span className="font-medium">{when(item.createdAt)}</span>
        <span className="text-text-secondary">{item.authorName ?? "Sin autor registrado"}</span>
        {isCurrent && <span className="text-xs font-medium text-text-secondary-strong">La más reciente</span>}
      </span>
      <span className="mt-0.5 line-clamp-2 text-sm text-text-secondary">{item.preview.trim() || "Sin texto"}</span>
    </button>
  );

  const theme = getMarkdownTheme(detail?.markdownTheme as KbMarkdownThemeId | undefined);
  return (
    <KbDialog
      open
      onClose={onClose}
      placement="side"
      title={selected ? when(selected.createdAt) : "Historial"}
      description={selected ? selected.authorName ?? undefined : "Toca una versión para leerla antes de restaurarla."}
      footer={
        selected ? (
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>
              <HugeiconsIcon icon={ArrowLeft01Icon} size={16} aria-hidden="true" /> Todas las versiones
            </Button>
            <Button disabled={!detail} onClick={() => void restore()}>Restaurar esta versión</Button>
          </>
        ) : undefined
      }
    >
      {selected ? (
        detailFailed ? (
          <ErrorState title="No se pudo leer la versión" onRetry={() => void view(selected)} />
        ) : !detail ? (
          <Skeleton shape="rows" count={5} label="Cargando la versión" />
        ) : (
          <div className="rounded-control px-4 py-5" style={{ backgroundColor: theme.bg, color: theme.text }}>
            <h3 className="mb-4 text-2xl font-semibold leading-tight">{detail.title || "Sin título"}</h3>
            {detail.content?.trim() ? <KbMarkdown content={detail.content} theme={detail.markdownTheme} /> : <p className="text-sm">Esta versión no tiene texto.</p>}
          </div>
        )
      ) : failed ? (
        <ErrorState title="No se pudo leer el historial" onRetry={() => void load()} />
      ) : !revisions ? (
        <Skeleton shape="rows" count={6} label="Cargando el historial" />
      ) : groups.length === 0 ? (
        <EmptyState title="Aún no hay versiones" body="Cada vez que se guarda la página queda aquí una copia." />
      ) : (
        <ul className="-mx-2 divide-y divide-line">
          {groups.map((group, index) => (
            <li key={group.latest.id} className="py-1">
              {row(group.latest, index === 0)}
              {group.older.length > 0 && (
                <details className="pl-3">
                  <summary className="flex min-h-11 cursor-pointer items-center px-3 text-xs font-medium text-text-secondary-strong hover:underline lg:min-h-8">
                    {group.older.length === 1 ? "1 guardado anterior de ese rato" : `${group.older.length} guardados anteriores de ese rato`}
                  </summary>
                  <ul>{group.older.map((item) => <li key={item.id}>{row(item, false)}</li>)}</ul>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
    </KbDialog>
  );
}
