"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useHeader } from "@/src/context/HeaderContext";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Delete02Icon, Folder01Icon, Upload01Icon } from "@hugeicons/core-free-icons";
import { KbRecents, KbRow, type KbRowData } from "@/src/components/kb/KbRow";
import { useKbContext } from "@/src/context/KbContext";
import { useKbActions } from "@/src/hooks/useKbActions";
import { useKbUpload } from "@/src/hooks/useKbUpload";
import { Button, DataList, EmptyState, Enter, ErrorState, PageHeader, Segmented, Skeleton } from "@/src/components/ui";
import { ShortLabel } from "@/src/components/ui/ShortLabel";
import { kbRequest } from "@/src/lib/kb-client";
import { kbIsShared, kbLocation, sortKbRows, type KbListRow, type KbSort } from "@/src/lib/kb-list";

type KbPage = KbListRow & Omit<KbRowData, "childCount"> & { _count: { children: number; relations: number; suggestions?: number }; snippet?: string };
type View = "folders" | "all";

export default function KbHomePage() {
  return (
    <Suspense>
      <KbHome />
    </Suspense>
  );
}

function KbHome() {
  // El buscador general llega con `/kb?q=…`.
  const linkedQuery = useSearchParams().get("q") ?? "";
  const kb = useKbContext();
  const { create, creating } = useKbActions();
  const upload = useKbUpload();
  const { setConfig, resetState } = useHeader();
  const [pages, setPages] = useState<KbPage[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [view, setView] = useState<View>("folders");
  const [sort, setSort] = useState<KbSort>("recent");
  const [query, setQuery] = useState(linkedQuery);
  const [prevLinked, setPrevLinked] = useState(linkedQuery);
  if (linkedQuery !== prevLinked) {
    setPrevLinked(linkedQuery);
    setQuery(linkedQuery);
  }
  /** Resultado de una búsqueda, con el texto que lo produjo: uno viejo nunca se enseña como si fuera el actual. */
  const [found, setFound] = useState<{ query: string; pages: KbPage[] | null } | null>(null);
  const [searchAttempt, setSearchAttempt] = useState(0);
  const text = query.trim();

  useEffect(() => {
    setConfig({ title: "Docs", pageHeader: true });
    return () => resetState();
  }, []); // eslint-disable-line

  const loadPages = useCallback(async () => {
    const result = await kbRequest<KbPage[]>("/api/kb?all=true", "No se pudieron leer las páginas");
    if (result.ok) setPages(result.data);
    setLoadError(!result.ok);
  }, []);
  // Se relee cuando algo se crea, se mueve o se borra, aquí o en el árbol lateral.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga de datos: el estado cambia al llegar la respuesta.
    void loadPages();
  }, [loadPages, kb.revision]);

  useEffect(() => {
    if (!text) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const result = await kbRequest<KbPage[]>(`/api/kb?q=${encodeURIComponent(text)}`, "No se pudo buscar");
      if (!stale) setFound({ query: text, pages: result.ok ? result.data : null });
    }, 250);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [text, searchAttempt, kb.revision]);

  const visible = useMemo(() => (pages ?? []).filter((page) => !kb.hiddenIds.has(page.id)), [pages, kb.hiddenIds]);
  const byId = useMemo(() => new Map(visible.map((page) => [page.id, page])), [visible]);
  const recent = useMemo(
    () => sortKbRows(visible.filter((page) => !page.isFolder), "recent").slice(0, 4).map((page) => ({ ...page, childCount: page._count.children, location: kbLocation(byId, page.id) })),
    [visible, byId],
  );
  const rows = useMemo(() => {
    const sorted = sortKbRows(view === "folders" ? visible.filter((page) => !page.parentId || !byId.has(page.parentId)) : visible, sort);
    // En el inicio, las carpetas van primero: son por donde se entra.
    return view === "folders" ? [...sorted.filter((page) => page.isFolder), ...sorted.filter((page) => !page.isFolder)] : sorted;
  }, [visible, byId, view, sort]);

  const current = found?.query === text ? found : null;
  const results = useMemo(() => current?.pages && sortKbRows(current.pages.filter((page) => !kb.hiddenIds.has(page.id)), sort), [current, kb.hiddenIds, sort]);

  const createActions = (
    <>
      <Button variant="secondary" onClick={upload.pick}>
        <HugeiconsIcon icon={Upload01Icon} size={16} aria-hidden="true" />
        <ShortLabel verb="Subir" noun="archivos" />
      </Button>
      <Button variant="secondary" onClick={() => void create(true)} disabled={creating}>
        <HugeiconsIcon icon={Folder01Icon} size={16} aria-hidden="true" />
        Nueva carpeta
      </Button>
      <Button onClick={() => void create(false)} disabled={creating}>
        <HugeiconsIcon icon={Add01Icon} size={16} aria-hidden="true" />
        <ShortLabel verb="Nueva" noun="página" />
      </Button>
    </>
  );

  const renderRow = (page: KbPage, withLocation: boolean) => (
    <KbRow
      page={{ ...page, childCount: page._count.children, pendingCount: page._count.suggestions }}
      location={withLocation ? kbLocation(byId, page.id) || "Inicio de Docs" : undefined}
      shared={kbIsShared(byId, page.id)}
      snippet={page.snippet}
    />
  );

  return (
    <main data-kb {...upload.dropProps} className="crm-mobile-bottom-clearance min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
      <Enter index={0}>
        <PageHeader title="Docs" subtitle="Documentación, guías y notas del equipo" actions={createActions} />
      </Enter>

      {visible.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Buscar en Docs"
            placeholder="Buscar en títulos y texto"
            className="crm-input min-w-0 flex-1 basis-60 sm:max-w-sm"
          />
          <select value={sort} onChange={(event) => setSort(event.target.value as KbSort)} aria-label="Ordenar" className="crm-input w-auto shrink-0">
            <option value="recent">Lo último primero</option>
            <option value="title">Por nombre</option>
          </select>
          {!text && (
            <Segmented label="Qué páginas ver" value={view} onChange={(value) => setView(value as View)} options={[{ value: "folders", label: "Por carpetas" }, { value: "all", label: "Todas" }]} />
          )}
        </div>
      )}

      {!text && visible.length > 4 && (
        <Enter index={1}>
          <KbRecents id="kb-recientes" pages={recent} />
        </Enter>
      )}

      <Enter index={2}>
        <section className="overflow-hidden rounded-surface border border-line bg-surface-elevated" aria-labelledby="kb-lista">
          <header className="flex min-h-14 items-center gap-2 border-b border-line px-4 sm:px-5">
            <h2 id="kb-lista" className="text-base font-semibold text-text-primary">{text ? "Resultados" : view === "folders" ? "Inicio de Docs" : "Todas las páginas"}</h2>
            <span role="status" className="text-sm tabular-nums text-text-secondary">{text ? results?.length : pages ? rows.length : ""}</span>
          </header>
          {text ? (
            !current ? (
              <Skeleton shape="rows" count={4} label="Buscando" />
            ) : !results ? (
              <ErrorState title="No se pudo buscar" onRetry={() => { setFound(null); setSearchAttempt((n) => n + 1); }} />
            ) : (
              <DataList
                label="Resultados"
                rows={results}
                getKey={(page) => page.id}
                renderRow={(page) => renderRow(page, true)}
                empty={<EmptyState title={`Nada con «${text}»`} body="Prueba con otra palabra o menos letras." action={<Button variant="secondary" onClick={() => setQuery("")}>Quitar búsqueda</Button>} />}
              />
            )
          ) : loadError && !pages ? (
            <ErrorState title="No se pudieron leer las páginas" onRetry={() => { setLoadError(false); void loadPages(); }} />
          ) : !pages ? (
            <Skeleton shape="rows" count={4} label="Cargando páginas" />
          ) : (
            <DataList
              label={view === "folders" ? "Inicio de Docs" : "Todas las páginas"}
              rows={rows}
              getKey={(page) => page.id}
              renderRow={(page) => renderRow(page, view === "all")}
              empty={<EmptyState title="Aún no hay páginas" body="Escribe aquí procesos, guías y notas del equipo. Las carpetas las agrupan." action={<div className="flex flex-wrap justify-center gap-2">{createActions}</div>} />}
            />
          )}
        </section>
      </Enter>
      <Link href="/kb/papelera" className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-control text-sm font-medium text-text-secondary outline-none hover:text-text-primary hover:underline focus-visible:ring-2 focus-visible:ring-focus">
        <HugeiconsIcon icon={Delete02Icon} size={16} aria-hidden="true" />
        Papelera
      </Link>
      {upload.element}
    </main>
  );
}
