"use client";

import { useDeferredValue, useId, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { Cancel01Icon, LinkSquare01Icon } from "@hugeicons/core-free-icons";
import KbInlineDocViewer from "@/src/components/KbInlineDocViewer";
import PageIcon from "@/src/components/kb/PageIcon";
import FormError from "@/src/components/vault/FormError";
import SearchField from "@/src/components/vault/SearchField";
import { ActionMenu, Block, Button, DataList, Dialog, EmptyState, ErrorState, Skeleton } from "@/src/components/ui";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useToast } from "@/src/context/ToastContext";
import { useLoad } from "@/src/hooks/useLoad";
import { input as inputCls } from "@/src/lib/crm-ui";
import { publicLinkQuestion, relationAudience } from "@/src/lib/kb-relations";
import { projectSection } from "@/src/lib/project-ui";
import { matchesText, vaultRequest } from "@/src/lib/vault-ui";

type KbPageRef = { id: string; title: string; emoji: string | null; isFolder: boolean };
type KbRelation = { id: string; page: KbPageRef };
type LinkPage = (pageId: string) => Promise<string>;

/** Páginas que se pintan en el buscador; con más, se pide afinar. */
const PICKER_LIMIT = 50;

/** Elegir una página o carpeta de Docs que ya existe. */
function PickerDialog({ linkedIds, link, onClose }: { linkedIds: Set<string>; link: LinkPage; onClose: () => void }) {
  const { data: pages, error: loadError, loading, retry } = useLoad<KbPageRef[]>("cargar la lista de Docs", "/api/kb?all=true");
  const [search, setSearch] = useState("");
  const [linking, setLinking] = useState<string | null>(null);
  const [error, setError] = useState("");
  const query = useDeferredValue(search);
  const found = useMemo(() => (pages ?? []).filter((page) => !linkedIds.has(page.id) && matchesText(query, page.title)), [pages, linkedIds, query]);

  async function choose(pageId: string) {
    setError("");
    setLinking(pageId);
    const failure = await link(pageId);
    setLinking(null);
    if (failure) return setError(failure);
    onClose();
  }

  return (
    <Dialog title="Vincular página o carpeta" busy={Boolean(linking)} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <SearchField value={search} onChange={setSearch} label="Buscar en Docs" placeholder="Buscar en Docs" />
        <FormError>{error}</FormError>
        {loading ? (
          <Skeleton shape="rows" count={4} label="Cargando Docs" />
        ) : !pages ? (
          <ErrorState title={loadError} onRetry={retry} />
        ) : found.length === 0 ? (
          <EmptyState
            title={query.trim() ? "Sin resultados" : "No queda nada por vincular"}
            body={query.trim() ? `Nada en Docs coincide con «${query.trim()}».` : "Todo lo que hay en Docs ya está en este proyecto, o Docs está vacío."}
          />
        ) : (
          <>
            <ul aria-label="Páginas de Docs" className="-mx-2">
              {found.slice(0, PICKER_LIMIT).map((page) => (
                <li key={page.id}>
                  <button
                    type="button"
                    disabled={Boolean(linking)}
                    onClick={() => void choose(page.id)}
                    className="flex min-h-11 w-full min-w-0 items-center gap-2 rounded-control px-2 text-left text-sm text-text-primary hover:bg-nav-hover disabled:opacity-50"
                  >
                    <PageIcon emoji={page.emoji} isFolder={page.isFolder} size={16} />
                    <span className="min-w-0 truncate">{page.title}</span>
                  </button>
                </li>
              ))}
            </ul>
            {found.length > PICKER_LIMIT && <p className="text-xs text-text-secondary">Salen {PICKER_LIMIT} de {found.length}. Escribe parte del nombre para encontrar el resto.</p>}
          </>
        )}
      </div>
    </Dialog>
  );
}

/** Crear una carpeta en Docs y vincularla. Si se crea pero no se vincula, solo se reintenta el vínculo. */
function FolderDialog({ link, onClose }: { link: LinkPage; onClose: () => void }) {
  const id = useId();
  const { confirm } = useConfirm();
  const [name, setName] = useState("");
  const [created, setCreated] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function close() {
    const question = created
      ? { title: "¿Cerrar sin vincular?", description: "La carpeta ya existe en Docs, pero no está en este proyecto.", confirmText: "Cerrar", cancelText: "Seguir aquí", variant: "warning" as const }
      : { title: "¿Descartar lo escrito?", description: "La carpeta no se ha creado.", confirmText: "Descartar", cancelText: "Seguir editando", variant: "warning" as const };
    if ((created || name.trim()) && !(await confirm(question))) return;
    onClose();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!name.trim()) return setError("Escribe el nombre de la carpeta.");
    setError("");
    setSaving(true);
    let pageId = created;
    if (!pageId) {
      const folder = await vaultRequest<{ id: string }>("crear la carpeta", "/api/kb", "POST", { title: name.trim(), isFolder: true });
      if (!folder.ok) {
        setSaving(false);
        return setError(folder.error);
      }
      pageId = folder.data.id;
      setCreated(pageId);
    }
    const failure = await link(pageId);
    setSaving(false);
    if (failure) return setError(`La carpeta ya está en Docs, pero falta vincularla. ${failure}`);
    onClose();
  }

  return (
    <Dialog
      title="Nueva carpeta del proyecto"
      busy={saving}
      onClose={() => void close()}
      footer={
        <>
          <Button variant="ghost" disabled={saving} onClick={() => void close()}>Cancelar</Button>
          <Button type="submit" form={`${id}-form`} loading={saving}>{created ? "Reintentar vínculo" : "Crear carpeta"}</Button>
        </>
      }
    >
      <form id={`${id}-form`} onSubmit={submit} noValidate className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-name`} className="text-sm font-semibold text-text-primary">Nombre</label>
          <input id={`${id}-name`} value={name} maxLength={190} disabled={Boolean(created)} onChange={(event) => setName(event.target.value)} autoComplete="off" className={inputCls} />
        </div>
        <FormError>{error}</FormError>
      </form>
    </Dialog>
  );
}

export default function ProjectDocsManager({ projectId, projectName }: { projectId: string; projectName: string }) {
  const router = useRouter();
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const { data: relations, error, loading, retry, reload, setData } = useLoad<KbRelation[]>("cargar los docs del proyecto", `/api/kb/relations?entityType=PROJECT&entityId=${encodeURIComponent(projectId)}`);
  const [dialog, setDialog] = useState<"pick" | "folder" | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const linkedIds = useMemo(() => new Set((relations ?? []).map((relation) => relation.page.id)), [relations]);

  /** Vincula y devuelve el texto del fallo, o vacío si salió bien. */
  async function link(pageId: string, done = "Vinculado al proyecto.", again = false) {
    const send = (acceptPublic: boolean) => vaultRequest("vincular el documento", `/api/kb/${pageId}/relations`, "POST", { entityType: "PROJECT", entityId: projectId, entityLabel: projectName, acceptPublic });
    // Deshacer vuelve a como estaba: ya se veía desde fuera.
    let result = await send(again);
    const audience = result.ok ? null : relationAudience(result.status, result.data);
    if (audience) {
      if (!(await confirm(publicLinkQuestion(audience)))) return "No se vinculó: el proyecto es público.";
      result = await send(true);
    }
    if (!result.ok) return result.error;
    addToast(done, "success");
    void reload();
    router.refresh();
    return "";
  }

  async function unlink(relation: KbRelation) {
    const result = await vaultRequest("quitar el documento", `/api/kb/${relation.page.id}/relations/${relation.id}`, "DELETE");
    if (!result.ok && result.status !== 404) return addToast(result.error, "error");
    setData((rows) => rows.filter((row) => row.id !== relation.id));
    // Se descartó cualquier lectura en camino (p. ej. la de un doc recién vinculado): se pide otra.
    void reload();
    router.refresh();
    addToast("Quitado del proyecto. Sigue en Docs.", "success", {
      label: "Deshacer",
      onClick: () => void link(relation.page.id, "Vinculado otra vez.", true).then((failure) => failure && addToast(failure, "error")),
    });
  }

  /** Vuelve a la lista con el foco en el doc que se abrió. */
  const closeDoc = () => {
    const opened = viewing;
    flushSync(() => setViewing(null));
    document.getElementById(`doc-${opened}`)?.focus();
  };

  if (viewing) {
    return (
      <div className={projectSection}>
        <KbInlineDocViewer initialPageId={viewing} onClose={closeDoc} />
      </div>
    );
  }

  return (
    <div className={projectSection}>
      {relations && error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-warning-soft px-3 py-2 text-sm text-warning">
          <span>Esta lista puede no estar al día. {error}</span>
          <Button size="sm" variant="outline" onClick={() => void reload()}>Reintentar</Button>
        </div>
      )}
      <Block
        title="Docs del proyecto"
        action={[
          { label: "Vincular", context: "una página de Docs", onClick: () => setDialog("pick") },
          { label: "Nueva carpeta", onClick: () => setDialog("folder") },
        ]}
      >
        {loading ? (
          <Skeleton shape="rows" count={4} label="Cargando docs" />
        ) : !relations ? (
          <ErrorState title={error} onRetry={retry} />
        ) : (
          <DataList
            label="Docs del proyecto"
            rows={relations}
            getKey={(relation) => relation.id}
            empty={<EmptyState title="Sin docs vinculados" body="Reúne aquí los guiones, propuestas y carpetas de este proyecto." action={<Button onClick={() => setDialog("pick")}>Vincular de Docs</Button>} />}
            renderRow={(relation) => (
              <>
                <button type="button" id={`doc-${relation.page.id}`} onClick={() => setViewing(relation.page.id)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left text-sm font-medium text-text-primary hover:underline">
                  <PageIcon emoji={relation.page.emoji} isFolder={relation.page.isFolder} size={16} />
                  <span className="truncate">{relation.page.title}</span>
                </button>
                <ActionMenu
                  portal
                  label={`Más acciones de «${relation.page.title}»`}
                  items={[
                    { key: "open", label: "Abrir en Docs", icon: LinkSquare01Icon, onSelect: () => router.push(`/kb/${relation.page.id}`) },
                    { key: "unlink", label: "Quitar del proyecto", icon: Cancel01Icon, onSelect: () => void unlink(relation) },
                  ]}
                />
              </>
            )}
          />
        )}
      </Block>
      {dialog === "pick" && <PickerDialog linkedIds={linkedIds} link={link} onClose={() => setDialog(null)} />}
      {dialog === "folder" && <FolderDialog link={link} onClose={() => setDialog(null)} />}
    </div>
  );
}
