"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { Alert02Icon, File01Icon, Tick02Icon } from "@hugeicons/core-free-icons";
import { Button, Skeleton } from "@/src/components/ui";
import { KbDialog } from "@/src/components/kb/KbDialog";
import { useKbContext } from "@/src/context/KbContext";
import { useToast } from "@/src/context/ToastContext";
import { kbRequest, type KbCreated } from "@/src/lib/kb-client";
import { kbAudience, kbMoveTargets, kbSharedThrough, type KbListRow } from "@/src/lib/kb-list";
import { UPLOAD_MAX_FILES, readMarkdownFile, uploadProblem } from "@/src/lib/kb-upload";

type Row = {
  key: number;
  file: string;
  title: string;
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

async function readFile(file: File, key: number): Promise<Row> {
  const base: Row = { key, file: file.name, title: file.name, content: "", problem: null, folderId: null, reason: null, state: "ready", error: null };
  const early = key >= UPLOAD_MAX_FILES ? `Se suben ${UPLOAD_MAX_FILES} archivos por vez. Súbelo en otra tanda.` : uploadProblem(file.name, file.size);
  if (early) return { ...base, problem: early };
  try {
    const read = readMarkdownFile(file.name, new Uint8Array(await file.arrayBuffer()));
    return read.ok ? { ...base, title: read.title, content: read.content } : { ...base, problem: read.reason };
  } catch {
    return { ...base, problem: "No se pudo leer el archivo." };
  }
}

/** Revisar lo que se va a subir: qué vale, a qué carpeta va y por qué. Nada se crea hasta pulsar «Subir». */
export function KbUploadDialog({ files, folderId, onClose, onNavigate }: { files: File[]; folderId: string | null; onClose: () => void; onNavigate?: () => void }) {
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

  const loadFolders = useCallback(async () => {
    const result = await kbRequest<KbListRow[]>("/api/kb?all=true", "No se pudieron leer las carpetas");
    if (result.ok) setPages(result.data);
    setFolderError(!result.ok);
  }, []);

  useEffect(() => {
    let stale = false;
    void (async () => {
      const read = await Promise.all(files.map(readFile));
      const valid = read.filter((row) => !row.problem);
      let found: Suggestion[] = [];
      // Dentro de una carpeta, ya se eligió el sitio.
      if (!folderId && valid.length > 0) {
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
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga de datos: el estado cambia al llegar la respuesta.
    void loadFolders();
    return () => {
      stale = true;
    };
  }, [files, folderId, hidden, loadFolders]);

  const byId = useMemo(() => new Map((pages ?? []).map((page) => [page.id, page])), [pages]);
  const folders = useMemo(() => (pages ? kbMoveTargets(pages, "").filter(({ page }) => !hidden.has(page.id)) : []), [pages, hidden]);
  const waiting = rows?.filter((row) => !row.problem && row.state !== "done") ?? [];
  const failed = waiting.some((row) => row.state === "failed");
  const patch = (key: number, change: Partial<Row>) => setRows((prev) => prev && prev.map((row) => (row.key === key ? { ...row, ...change } : row)));

  const close = () => {
    if (!sending) onClose();
  };

  const submit = async () => {
    setSending(true);
    const parents = new Set<string | null>();
    let last: KbCreated | null = null;
    let done = 0;
    for (const row of waiting) {
      patch(row.key, { state: "sending", error: null });
      const result = await kbRequest<KbCreated>("/api/kb", "No se subió", { method: "POST", body: { title: row.title, content: row.content, parentId: row.folderId, isFolder: false } });
      if (result.ok) {
        last = result.data;
        done++;
        parents.add(row.folderId);
        patch(row.key, { state: "done" });
      } else {
        // Sin su carpeta, el destino pasa a ser lo que enseña el selector: el inicio.
        patch(row.key, result.status === 404 ? { state: "failed", folderId: null, reason: null, error: "Esa carpeta ya no existe. Irá al inicio de Docs, o elige otra." } : { state: "failed", error: `${result.error}. El archivo sigue aquí: puedes reintentar.` });
      }
    }
    for (const parentId of parents) await kb.syncTree({ type: "create", parentId });
    setSending(false);
    const left = waiting.length - done;
    if (left > 0) return void loadFolders();
    const created = last;
    addToast(done === 1 ? "Documento subido" : `${done} documentos subidos`, "success", done === 1 && created ? { label: "Abrir", onClick: () => { onNavigate?.(); router.push(`/kb/${created.id}`); } } : undefined);
    if (!rows?.some((row) => row.problem)) onClose();
  };

  const finished = rows !== null && waiting.length === 0;

  return (
    <KbDialog
      open
      onClose={close}
      title={files.length === 1 ? "Subir un archivo" : `Subir ${files.length} archivos`}
      description="Cada archivo se convierte en un documento."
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
        <Skeleton shape="rows" count={Math.min(files.length, 4)} label="Leyendo los archivos" />
      ) : (
        <>
          {suggestError && <p className="mb-3 text-sm text-text-secondary">No se pudieron sugerir carpetas. Elige tú el sitio.</p>}
          {folderError && (
            <p role="alert" className="mb-3 flex flex-wrap items-center gap-2 rounded-control bg-warning-soft px-3 py-2 text-sm">
              <span className="min-w-0 flex-1">No se pudieron leer las carpetas.</span>
              <Button size="sm" variant="secondary" onClick={() => void loadFolders()}>Reintentar</Button>
            </p>
          )}
          <ul className="divide-y divide-line">
            {rows.map((row) => {
              const through = kbSharedThrough(byId, row.folderId).at(-1);
              return (
                <li key={row.key} className="flex items-start gap-3 py-4 first:pt-0 last:pb-0">
                  <HugeiconsIcon
                    icon={row.problem || row.state === "failed" ? Alert02Icon : row.state === "done" ? Tick02Icon : File01Icon}
                    size={18}
                    aria-hidden="true"
                    className={`mt-0.5 shrink-0 ${row.problem || row.state === "failed" ? "text-danger" : row.state === "done" ? "text-success" : "text-text-secondary"}`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium [overflow-wrap:anywhere]">{row.title}</p>
                    {row.title !== row.file && <p className="mt-0.5 truncate text-xs text-text-secondary" title={row.file}>{row.file}</p>}
                    {row.problem ? (
                      <p className="mt-1 text-sm text-danger">No se sube. {row.problem}</p>
                    ) : row.state === "done" ? (
                      <p role="status" className="mt-1 text-sm text-text-secondary">Subido.</p>
                    ) : (
                      <>
                        <label htmlFor={`${id}-${row.key}`} className="mb-1 mt-2 block text-xs font-medium text-text-secondary-strong">Carpeta{row.reason ? " sugerida" : ""}</label>
                        <select
                          id={`${id}-${row.key}`}
                          value={row.folderId ?? ""}
                          disabled={sending || !pages}
                          onChange={(event) => patch(row.key, { folderId: event.target.value || null, reason: null })}
                          className="crm-input w-full"
                        >
                          <option value="">Inicio de Docs</option>
                          {folders.map(({ page, depth }) => <option key={page.id} value={page.id}>{`${"\u00a0\u00a0\u00a0".repeat(depth)}${page.title || "Sin título"}`}</option>)}
                        </select>
                        {row.reason && <p className="mt-1.5 text-sm text-text-secondary">{row.reason}</p>}
                        {through && <p className="mt-1.5 text-sm font-medium text-warning">{kbAudience(through)} podrá abrirlo.</p>}
                        {row.error && <p role="alert" className="mt-1.5 text-sm text-danger">{row.error}</p>}
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </KbDialog>
  );
}
