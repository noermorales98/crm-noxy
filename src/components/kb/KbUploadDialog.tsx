"use client";

import { Fragment, useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon, Cancel01Icon, File01Icon, Folder01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Button, Skeleton } from "@/src/components/ui";
import { KbDialog } from "@/src/components/kb/KbDialog";
import { useKbContext } from "@/src/context/KbContext";
import { useToast } from "@/src/context/ToastContext";
import { kbRequest, renameKbPage, type KbCreated, type KbResult } from "@/src/lib/kb-client";
import { kbAudience, kbMoveTargets, kbSharedThrough, type KbListRow } from "@/src/lib/kb-list";
import { TITLE_MAX, UPLOAD_MAX_FILES, UPLOAD_MAX_FOLDER_FILES, planUpload, readMarkdownFile, titleFromName, uploadFolders, uploadProblem, type UploadSource } from "@/src/lib/kb-upload";

type Row = {
  key: number;
  /** Ruta dentro de la carpeta elegida; en un archivo suelto, su nombre. */
  path: string;
  title: string;
  /** El título encontrado: vuelve si se deja el nombre en blanco. */
  found: string;
  /** El archivo no trae título y se usa su nombre. */
  fromName: boolean;
  content: string;
  /** Motivo por el que no se puede subir. */
  problem: string | null;
  folderId: string | null;
  /** Por qué se propone esa carpeta. */
  reason: string | null;
  state: "ready" | "sending" | "done" | "failed";
  error: string | null;
};
type Suggestion = { folderId: string; title: string; reason: string } | null;

/** Lo que mira la sugerencia: el principio del texto basta. */
const SUGGEST_CHARS = 6000;

async function readFile({ file, path }: UploadSource, key: number, tree: boolean): Promise<Row> {
  const base: Row = { key, path, title: file.name, found: file.name, fromName: false, content: "", problem: null, folderId: null, reason: null, state: "ready", error: null };
  const early = !tree && key >= UPLOAD_MAX_FILES ? `Se suben ${UPLOAD_MAX_FILES} archivos por vez. Súbelo en otra tanda.` : uploadProblem(file.name, file.size);
  if (early) return { ...base, problem: early };
  try {
    const read = readMarkdownFile(file.name, new Uint8Array(await file.arrayBuffer()));
    return read.ok ? { ...base, title: read.title, found: read.title, fromName: read.fromName, content: read.content } : { ...base, problem: read.reason };
  } catch {
    return { ...base, problem: "No se pudo leer el archivo." };
  }
}

const folderName = (path: string) => titleFromName(path.split("/").at(-1) ?? "");

/**
 * Revisar lo que se va a subir: con qué nombre, a qué carpeta va y por qué. Nada se crea hasta pulsar «Subir».
 * De una carpeta se crea la misma estructura dentro de un solo destino; los archivos sueltos eligen cada uno el suyo.
 */
export function KbUploadDialog({ sources, folderId, onClose, onNavigate }: { sources: UploadSource[]; folderId: string | null; onClose: () => void; onNavigate?: () => void }) {
  const id = useId();
  const router = useRouter();
  const kb = useKbContext();
  // Una carpeta recién borrada, que aún espera «Deshacer», no es destino.
  const [hidden] = useState(kb.hiddenIds);
  const { addToast } = useToast();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [pages, setPages] = useState<KbListRow[] | null>(null);
  const [folderError, setFolderError] = useState(false);
  const [suggestError, setSuggestError] = useState(false);
  const [sending, setSending] = useState(false);
  const { tree, items, skipped, overflow } = useMemo(() => planUpload(sources), [sources]);
  const [destination, setDestination] = useState(folderId);
  const [folderTitles, setFolderTitles] = useState<Record<string, string>>({});
  /** Carpetas ya creadas, por su ruta: al reintentar no se repiten. */
  const [created, setCreated] = useState<ReadonlyMap<string, string>>(new Map());

  /** Lo que ya había al abrir la ventana y lo que ha creado ella. */
  const known = useRef<Set<string> | null>(null);
  /** Envíos que se cortaron sin respuesta: no se sabe si llegaron a crearse. */
  const uncertain = useRef(new Map<string, { title: string; parentId: string | null }>());

  const loadFolders = useCallback(async () => {
    const result = await kbRequest<KbListRow[]>("/api/kb?all=true", "No se pudieron leer las carpetas");
    if (result.ok) {
      setPages(result.data);
      known.current ??= new Set(result.data.map((page) => page.id));
    }
    setFolderError(!result.ok);
  }, []);

  useEffect(() => {
    let stale = false;
    void (async () => {
      const read = await Promise.all(items.map((item, key) => readFile(item, key, tree)));
      const valid = read.filter((row) => !row.problem);
      let found: Suggestion[] = [];
      // Dentro de una carpeta, ya se eligió el sitio.
      if (!tree && !folderId && valid.length > 0) {
        const result = await kbRequest<Suggestion[]>("/api/kb/suggest-folder", "No se pudo sugerir una carpeta", {
          method: "POST",
          body: { items: valid.map((row) => ({ title: row.title, content: row.content.slice(0, SUGGEST_CHARS) })) },
        });
        if (stale) return;
        if (result.ok) found = result.data;
        setSuggestError(!result.ok);
      }
      if (stale) return;
      setRows(
        read.map((row) => {
          const proposed = row.problem ? null : found[valid.indexOf(row)] ?? null;
          const suggestion = proposed && !hidden.has(proposed.folderId) ? proposed : null;
          return { ...row, folderId: folderId ?? suggestion?.folderId ?? null, reason: suggestion?.reason ?? null };
        }),
      );
    })();
    void loadFolders();
    return () => {
      stale = true;
    };
  }, [items, tree, folderId, hidden, loadFolders]);

  const byId = useMemo(() => new Map((pages ?? []).map((page) => [page.id, page])), [pages]);
  const folders = useMemo(() => (pages ? kbMoveTargets(pages, "").filter(({ page }) => !hidden.has(page.id)) : []), [pages, hidden]);
  const waiting = rows?.filter((row) => !row.problem && row.state !== "done") ?? [];
  const failed = waiting.some((row) => row.state === "failed");
  const remove = (key: number) => setRows((prev) => prev && prev.filter((row) => row.key !== key));
  const patch = (key: number, change: Partial<Row>) => setRows((prev) => prev && prev.map((row) => (row.key === key ? { ...row, ...change } : row)));

  const close = () => {
    if (!sending) onClose();
  };

  /** `key`: el archivo o la carpeta de origen, para reconocerlo al reintentar. */
  const create = async (key: string, title: string, parentId: string | null, content?: string): Promise<KbResult<KbCreated>> => {
    const isFolder = content === undefined;
    const fallback = isFolder ? "No se creó la carpeta" : "No se subió";
    const tried = uncertain.current.get(key);
    if (tried) {
      // La vez anterior se cortó sin respuesta: puede que sí se creara. Se busca antes de crear otra.
      const list = await kbRequest<KbCreated[]>(`/api/kb${tried.parentId ? `?parentId=${tried.parentId}` : ""}`, fallback);
      if (!list.ok) return list;
      const match = tried.parentId === parentId ? list.data.find((page) => page.title === tried.title && page.isFolder === isFolder && !known.current?.has(page.id)) : undefined;
      if (match) {
        if (title !== tried.title) {
          const renamed = await renameKbPage(match.id, title);
          if (!renamed.ok) return renamed;
        }
        uncertain.current.delete(key);
        known.current?.add(match.id);
        return { ok: true, data: match };
      }
      uncertain.current.delete(key);
    }
    const result = await kbRequest<KbCreated>("/api/kb", fallback, { method: "POST", body: { title, content, parentId, isFolder } });
    if (result.ok) known.current?.add(result.data.id);
    else if (result.status === 0 || result.status >= 500) uncertain.current.set(key, { title, parentId });
    return result;
  };

  const submit = async () => {
    setSending(true);
    const parents = new Set<string | null>();
    const folderIds = new Map(created);
    let last: KbCreated | null = null;
    let done = 0;

    /** Crea el documento y, antes, las carpetas de su ruta que falten. */
    const send = async (row: Row): Promise<KbResult<KbCreated>> => {
      let parentId = tree ? destination : row.folderId;
      parents.add(parentId);
      for (const path of tree ? uploadFolders(row.path) : []) {
        const known = folderIds.get(path);
        if (known) {
          parentId = known;
          continue;
        }
        const folder = await create(path, folderTitles[path]?.trim() || folderName(path), parentId);
        if (!folder.ok) return folder;
        folderIds.set(path, folder.data.id);
        setCreated(new Map(folderIds));
        parentId = folder.data.id;
      }
      return create(`${row.key}`, row.title.trim() || row.found, parentId, row.content);
    };

    /** Qué pasa cuando la carpeta donde iba ya no está. */
    const lostFolder = async (): Promise<string> => {
      const live = tree && folderIds.size > 0 ? await kbRequest<KbListRow[]>("/api/kb?all=true", "") : null;
      const ids = live?.ok ? new Set(live.data.map((page) => page.id)) : null;
      const lost = ids ? [...folderIds].filter(([, folder]) => !ids.has(folder)) : [];
      for (const [path] of lost) folderIds.delete(path);
      setCreated(new Map(folderIds));
      if (tree && destination && (!live || (ids && !ids.has(destination)))) setDestination(null);
      else if (tree) return "Su carpeta ya no existe. Al reintentar se crea otra vez.";
      // Sin su carpeta, el destino pasa a ser lo que enseña el selector: el inicio.
      return "Esa carpeta ya no existe. Irá al inicio de Docs, o elige otra.";
    };

    for (const row of waiting) {
      patch(row.key, { state: "sending", error: null });
      const result = await send(row);
      if (result.ok) {
        last = result.data;
        done++;
        patch(row.key, { state: "done" });
      } else {
        patch(row.key, result.status === 404 ? { state: "failed", folderId: null, reason: null, error: await lostFolder() } : { state: "failed", error: `${result.error}. El archivo sigue aquí: puedes reintentar.` });
        // Cada documento se pone al final de su carpeta: seguir con el siguiente rompería el orden.
        break;
      }
    }
    for (const parentId of parents) await kb.syncTree({ type: "create", parentId });
    setSending(false);
    const left = waiting.length - done;
    if (left > 0) return void loadFolders();
    const top = tree ? folderIds.get(uploadFolders(waiting[0].path)[0] ?? "") : undefined;
    const open = top ?? (done === 1 ? last?.id : undefined);
    addToast(done === 1 ? "Documento subido" : `${done} documentos subidos`, "success", open ? { label: "Abrir", onClick: () => { onNavigate?.(); router.push(`/kb/${open}`); } } : undefined);
    if (!rows?.some((row) => row.problem)) onClose();
  };

  const folderOptions = (
    <>
      <option value="">Inicio de Docs</option>
      {folders.map(({ page, depth }) => <option key={page.id} value={page.id}>{`${"\u00a0\u00a0\u00a0".repeat(depth)}${page.title || "Sin título"}`}</option>)}
    </>
  );
  const destinationThrough = kbSharedThrough(byId, destination).at(-1);
  // Más de tres niveles no caben en el teléfono: desde ahí ya no se mete más.
  const indent = (depth: number) => ({ paddingLeft: `${Math.min(depth, 3) * 1.25}rem` });
  const finished = rows !== null && waiting.length === 0;

  return (
    <KbDialog
      open
      onClose={close}
      title={tree ? "Subir una carpeta" : items.length === 1 ? "Subir un archivo" : `Subir ${items.length} archivos`}
      description={items.length > 1 ? "Revisa los nombres antes de subir. Se crean en orden alfabético, según el nombre del archivo." : "Revisa el nombre antes de subir."}
      footer={
        finished ? (
          <Button onClick={onClose}>Cerrar</Button>
        ) : (
          <>
            <Button variant="ghost" disabled={sending} onClick={close}>Cancelar</Button>
            <Button loading={sending} disabled={!rows || !pages} onClick={() => void submit()}>
              {failed ? "Reintentar" : waiting.length === 1 ? "Subir 1 documento" : `Subir ${waiting.length || ""} documentos`}
            </Button>
          </>
        )
      }
    >
      {!rows ? (
        <Skeleton shape="rows" count={Math.min(Math.max(items.length, 1), 4)} label="Leyendo los archivos" />
      ) : (
        <>
          {suggestError && <p className="mb-3 text-sm text-text-secondary">No se pudieron sugerir carpetas. Elige tú el sitio.</p>}
          {folderError && (
            <p role="alert" className="mb-3 flex flex-wrap items-center gap-2 rounded-control bg-warning-soft px-3 py-2 text-sm">
              <span className="min-w-0 flex-1">No se pudieron leer las carpetas.</span>
              <Button size="sm" variant="secondary" onClick={() => void loadFolders()}>Reintentar</Button>
            </p>
          )}
          {tree && rows.length > 0 && (
            <div className="mb-4">
              <label htmlFor={`${id}-destino`} className="mb-1 block text-xs font-medium text-text-secondary-strong">Dónde se crea</label>
              {/* Con parte ya creada, cambiarlo la dejaría repartida en dos sitios. */}
              <select id={`${id}-destino`} value={destination ?? ""} disabled={sending || !pages || created.size > 0} onChange={(event) => setDestination(event.target.value || null)} className="crm-input w-full">
                {folderOptions}
              </select>
              {destinationThrough && <p className="mt-1.5 text-sm font-medium text-warning">{kbAudience(destinationThrough)} podrá abrirlo.</p>}
            </div>
          )}
          {rows.length === 0 && <p className="text-sm text-text-secondary">{items.length === 0 ? "Esta carpeta no tiene archivos .md." : "No queda ningún archivo por subir."}</p>}
          <ul className={tree ? "space-y-3" : "divide-y divide-line"}>
            {rows.map((row, index) => {
              const through = kbSharedThrough(byId, row.folderId).at(-1);
              const inside = tree ? uploadFolders(row.path) : [];
              const before = new Set(index > 0 ? uploadFolders(rows[index - 1].path) : []);
              const name = row.path.split("/").at(-1);
              return (
                <Fragment key={row.key}>
                  {inside.filter((path) => !before.has(path)).map((path) => (
                    <li key={path} className="flex items-center gap-3" style={indent(path.split("/").length - 1)}>
                      <HugeiconsIcon icon={Folder01Icon} size={18} aria-hidden="true" className="shrink-0 text-text-secondary" />
                      <input
                        value={folderTitles[path] ?? folderName(path)}
                        maxLength={TITLE_MAX}
                        disabled={sending || created.has(path)}
                        aria-label={`Nombre de la carpeta ${path}`}
                        onChange={(event) => { const { value } = event.target; setFolderTitles((prev) => ({ ...prev, [path]: value })); }}
                        onBlur={(event) => { if (!event.target.value.trim()) setFolderTitles((prev) => ({ ...prev, [path]: folderName(path) })); }}
                        className="crm-input min-w-0 flex-1 font-semibold"
                      />
                    </li>
                  ))}
                  <li className={`flex items-start gap-3 ${tree ? "" : "py-4 first:pt-0 last:pb-0"}`} style={indent(inside.length)}>
                    <HugeiconsIcon
                      icon={row.problem || row.state === "failed" ? Alert02Icon : row.state === "done" ? Tick02Icon : File01Icon}
                      size={18}
                      aria-hidden="true"
                      className={`mt-3 shrink-0 ${row.problem || row.state === "failed" ? "text-danger" : row.state === "done" ? "text-success" : "text-text-secondary"}`}
                    />
                    <div className="min-w-0 flex-1">
                      {row.problem || row.state === "done" ? (
                        <p className="pt-2.5 text-sm font-medium [overflow-wrap:anywhere]">{row.title}</p>
                      ) : (
                        <input
                          value={row.title}
                          maxLength={TITLE_MAX}
                          disabled={sending}
                          aria-label={`Nombre del documento de ${row.path}`}
                          onChange={(event) => patch(row.key, { title: event.target.value })}
                          onBlur={(event) => { if (!event.target.value.trim()) patch(row.key, { title: row.found }); }}
                          className="crm-input w-full"
                        />
                      )}
                      {!row.problem && <p className="mt-1 truncate text-xs text-text-secondary" title={row.path}>{name}{row.fromName && " · Sin título dentro: se usa el nombre del archivo"}</p>}
                      {row.problem ? (
                        <p className="mt-1 text-sm text-danger">No se sube. {row.problem}</p>
                      ) : row.state === "done" ? (
                        <p role="status" className="mt-1 text-sm text-text-secondary">Subido.</p>
                      ) : (
                        <>
                          {!tree && (
                            <>
                              <label htmlFor={`${id}-${row.key}`} className="mb-1 mt-2 block text-xs font-medium text-text-secondary-strong">Carpeta{row.reason ? " sugerida" : ""}</label>
                              <select
                                id={`${id}-${row.key}`}
                                value={row.folderId ?? ""}
                                disabled={sending || !pages}
                                onChange={(event) => patch(row.key, { folderId: event.target.value || null, reason: null })}
                                className="crm-input w-full"
                              >
                                {folderOptions}
                              </select>
                              {row.reason && <p className="mt-1.5 text-sm text-text-secondary">{row.reason}</p>}
                              {through && <p className="mt-1.5 text-sm font-medium text-warning">{kbAudience(through)} podrá abrirlo.</p>}
                            </>
                          )}
                          {row.error && <p role="alert" className="mt-1.5 text-sm text-danger">{row.error}</p>}
                        </>
                      )}
                    </div>
                    {row.state !== "done" && (
                      <button
                        type="button"
                        disabled={sending}
                        onClick={() => remove(row.key)}
                        aria-label={`Quitar ${row.path} de la lista`}
                        title="Quitar de la lista"
                        className="flex size-11 shrink-0 items-center justify-center rounded-full text-text-secondary outline-none hover:bg-nav-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus disabled:opacity-40 lg:size-10"
                      >
                        <HugeiconsIcon icon={Cancel01Icon} size={14} aria-hidden="true" />
                      </button>
                    )}
                  </li>
                </Fragment>
              );
            })}
          </ul>
          {skipped > 0 && <p className="mt-4 text-sm text-text-secondary">{skipped === 1 ? "Queda fuera 1 archivo que no es .md." : `Quedan fuera ${skipped} archivos que no son .md.`}</p>}
          {overflow > 0 && <p className="mt-4 text-sm font-medium text-warning">{`Se suben ${UPLOAD_MAX_FOLDER_FILES} archivos por vez. Los últimos ${overflow} no entran: súbelos en otra tanda.`}</p>}
        </>
      )}
    </KbDialog>
  );
}
