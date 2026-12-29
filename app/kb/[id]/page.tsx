"use client";

import { useState, useEffect, useCallback } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { useHeader } from "@/src/context/HeaderContext";
import { useAi } from "@/src/hooks/useAi";
import { useOptionalKbContext } from "@/src/context/KbContext";
import KbEditor from "@/src/components/kb/KbEditor";
import type { KbRelation } from "@/src/components/kb/KbRelationsInline";
import type { KbChildRow, KbTreeNodeDto } from "@/src/components/kb/KbFolderView";
import type { KbFolderStats } from "@/src/lib/kb-folder-stats";
import { EmptyState, ErrorState, Skeleton, buttonClass } from "@/src/components/ui";
import { parseWordSpot } from "@/src/lib/kb-reading-marks";
import { KB_RENAMED_EVENT, kbRequest, type KbRenamedDetail } from "@/src/lib/kb-client";

interface KbPage {
  id: string;
  title: string;
  emoji: string | null;
  iconColor: string | null;
  iconBg: string | null;
  content: string | null;
  isPublished: boolean;
  isFolder: boolean;
  parentId: string | null;
  markdownTheme?: string | null;
  updatedAt: string;
  ancestors: Array<{ id: string; title: string; emoji: string | null }>;
  relations: KbRelation[];
  children?: KbChildRow[];
  folderStats?: KbFolderStats | null;
  tree?: KbTreeNodeDto[] | null;
  isShared: boolean;
  sharesChildren: boolean;
  sharedBy: { id: string; title: string } | null;
  publicProject: string | null;
  publicProjectFolder: string | null;
  sourceAppointmentId?: string | null;
  pendingCount: number;
}

type Loaded = { id: string; page: KbPage | null; problem: "missing" | "failed" | null };

export default function KbPageEditor() {
  const params = useParams();
  const { setConfig, resetState } = useHeader();
  const kb = useOptionalKbContext();
  const id = params?.id as string;
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const query = useSearchParams();
  const startEditing = query.get("editar") === "1";
  const startAt = parseWordSpot(query.get("palabra"));

  const load = useCallback(async () => {
    const result = await kbRequest<KbPage>(`/api/kb/${id}`, "No se pudo abrir");
    setLoaded((prev) => {
      if (result.ok) return { id, page: result.data, problem: null };
      if (result.status === 404) return { id, page: null, problem: "missing" };
      // Un fallo al refrescar no quita de la pantalla lo que ya se estaba leyendo o escribiendo.
      return prev?.id === id && prev.page ? prev : { id, page: null, problem: "failed" };
    });
  }, [id]);
  const revision = kb?.revision;
  // También al mover, crear o borrar algo: cambian la ruta de carpetas y el contenido de una carpeta.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga de datos: el estado cambia al llegar la respuesta.
    void load();
  }, [load, revision]);

  // Lo que llegó de otra página no se enseña mientras carga esta.
  const current = loaded?.id === id ? loaded : null;
  const page = current?.page ?? null;
  const [liveTitle, setLiveTitle] = useState<KbRenamedDetail | null>(null);
  useEffect(() => {
    const onRenamed = (event: Event) => setLiveTitle((event as CustomEvent<KbRenamedDetail>).detail);
    window.addEventListener(KB_RENAMED_EVENT, onRenamed);
    return () => window.removeEventListener(KB_RENAMED_EVENT, onRenamed);
  }, []);
  const title = page ? (liveTitle?.id === page.id ? liveTitle.title : page.title) || "Sin título" : null;

  // El título llega al encabezado común: de ahí lo toma «Recientes» en la barra lateral.
  useEffect(() => {
    if (title) setConfig({ title, pageHeader: true });
    return () => {
      setConfig({});
      resetState();
    };
  }, [id, title, setConfig, resetState]);

  const { setPageContext } = useAi();
  const pageId = page?.id;
  const isFolder = page?.isFolder;
  const isPublished = page?.isPublished;
  useEffect(() => {
    if (!pageId || !title) return;
    setPageContext({ page: "kb", id: pageId, label: title, data: { isFolder, isPublished } });
    return () => setPageContext(null);
  }, [pageId, title, isFolder, isPublished, setPageContext]);

  if (!current) {
    return (
      <div className="min-h-0 flex-1 bg-surface-elevated px-4 py-16 sm:px-10">
        <div className="mx-auto max-w-[640px]"><Skeleton shape="rows" count={6} label="Cargando la página" /></div>
      </div>
    );
  }

  if (!page) {
    return (
      <div data-kb className="flex min-h-0 flex-1 flex-col items-center justify-center bg-surface-elevated">
        <h1 className="sr-only">{current.problem === "missing" ? "Esta página ya no existe" : "No se pudo abrir la página"}</h1>
        {current.problem === "missing" ? (
          <EmptyState title="Esta página ya no existe" body="Se eliminó, o el enlace está incompleto." action={<Link href="/kb" className={buttonClass({ variant: "secondary" })}>Ir a Docs</Link>} />
        ) : (
          <ErrorState title="No se pudo abrir la página" onRetry={() => { setLoaded(null); void load(); }} />
        )}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden">
      <KbEditor
        key={page.id}
        pageId={page.id}
        parentId={page.parentId}
        initialTitle={page.title}
        initialEmoji={page.emoji}
        initialIconColor={page.iconColor}
        initialIconBg={page.iconBg}
        initialContent={page.content || ""}
        initialPublished={page.isPublished}
        initialMarkdownTheme={page.markdownTheme}
        initialRelations={page.relations}
        initialUpdatedAt={page.updatedAt}
        initialPendingSuggestions={page.pendingCount}
        startEditing={startEditing}
        startAt={startAt}
        onTitleSaved={(saved) => setLiveTitle({ id: page.id, title: saved })}
        share={{ isShared: page.isShared, sharedBy: page.sharedBy, publicProject: page.publicProject, publicProjectFolder: page.publicProjectFolder }}
        appointmentId={page.sourceAppointmentId ?? null}
        onShareChange={(shared) => setLoaded((prev) => (prev?.page ? { ...prev, page: { ...prev.page, ...shared } } : prev))}
        isFolder={page.isFolder}
        ancestors={page.ancestors}
        folderStats={page.folderStats}
        folderChildren={page.children}
        folderTree={page.tree ?? undefined}
      />
    </div>
  );
}
