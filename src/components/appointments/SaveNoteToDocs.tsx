"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { HugeiconsIcon } from "@hugeicons/react";
import { FileAddIcon } from "@hugeicons/core-free-icons";
import { KbDialog } from "@/src/components/kb/KbDialog";
import { Button, ErrorState, Skeleton, buttonClass } from "@/src/components/ui";
import { useKbContext } from "@/src/context/KbContext";
import { useToast } from "@/src/context/ToastContext";
import { kbRequest } from "@/src/lib/kb-client";
import { hasPermission } from "@/src/lib/permissions";

type Preview = {
  doc: { state: "none" } | { state: "saved"; pageId: string } | { state: "trashed"; rootId: string; rootTitle: string };
  empty: boolean;
  folder: { id: string; title: string } | null;
  client: string | null;
  exposure: string | null;
  sendsToNotion: boolean;
};

/** Guarda una nota de la cita como documento en la carpeta Reuniones. Solo para quien puede abrir Docs. */
export function SaveNoteToDocs({ noteId, title }: { noteId: string; title: string | null }) {
  const { data: session } = useSession();
  const [open, setOpen] = useState(false);
  if (!hasPermission(session?.role, session?.permissions, "kb")) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className={buttonClass({ variant: "ghost", size: "xs" })}>
        <HugeiconsIcon icon={FileAddIcon} size={14} aria-hidden="true" />
        Guardar en Docs
      </button>
      {open && <SaveDialog noteId={noteId} title={title} onClose={() => setOpen(false)} />}
    </>
  );
}

function SaveDialog({ noteId, title, onClose }: { noteId: string; title: string | null; onClose: () => void }) {
  const router = useRouter();
  const kb = useKbContext();
  const { addToast } = useToast();
  const url = `/api/granola/notes/${noteId}/document`;
  const [preview, setPreview] = useState<Preview | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const result = await kbRequest<Preview>(url, "No se pudo comprobar la nota");
    if (result.ok) setPreview(result.data);
    setFailed(!result.ok);
  }, [url]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga de datos: el estado cambia al llegar la respuesta.
    void load();
  }, [load]);

  const openDoc = (pageId: string) => {
    onClose();
    router.push(`/kb/${pageId}`);
  };
  const problem = (result: { error: string; body?: unknown }) => (result.body as { error?: string } | null)?.error ?? result.error;

  const save = async () => {
    setBusy(true);
    const result = await kbRequest<{ pageId: string; created: boolean }>(url, "No se guardó en Docs", { method: "POST" });
    setBusy(false);
    if (!result.ok) {
      addToast(problem(result), "error");
      return void load();
    }
    const { pageId, created } = result.data;
    if (created) void kb.syncTree({ type: "create", parentId: preview?.folder?.id ?? null });
    onClose();
    addToast(created ? "Guardada en Docs" : "Ya estaba en Docs", "success", { label: "Abrir", onClick: () => router.push(`/kb/${pageId}`) });
  };
  const restore = async (rootId: string) => {
    setBusy(true);
    const result = await kbRequest<{ parentId: string | null }>(`/api/kb/trash/${rootId}`, "No se recuperó", { method: "POST" });
    setBusy(false);
    if (!result.ok) addToast(problem(result), "error");
    else {
      addToast("Recuperado", "success");
      void kb.syncTree({ type: "create", parentId: result.data.parentId });
    }
    await load();
  };

  const doc = preview?.doc;
  const folder = preview?.folder?.title || "Reuniones";
  return (
    <KbDialog
      open
      onClose={() => { if (!busy) onClose(); }}
      title="Guardar en Docs"
      description={title || undefined}
      footer={
        <>
          <Button variant="ghost" disabled={busy} onClick={onClose}>{doc?.state === "saved" ? "Cerrar" : "Cancelar"}</Button>
          {doc?.state === "saved" ? (
            <Button onClick={() => openDoc(doc.pageId)}>Abrir el documento</Button>
          ) : doc?.state === "trashed" ? (
            <Button loading={busy} onClick={() => void restore(doc.rootId)}>Recuperar</Button>
          ) : (
            <Button loading={busy} disabled={!preview || preview.empty} onClick={() => void save()}>Guardar documento</Button>
          )}
        </>
      }
    >
      {failed ? (
        <ErrorState title="No se pudo comprobar la nota" onRetry={() => void load()} />
      ) : !preview || !doc ? (
        <Skeleton shape="rows" count={2} label="Comprobando la nota" />
      ) : doc.state === "saved" ? (
        <p className="text-sm">Esta nota ya está guardada en Docs.</p>
      ) : doc.state === "trashed" ? (
        <p className="text-sm">
          Su documento está en la papelera de Docs{doc.rootTitle ? `, dentro de lo que se borró con «${doc.rootTitle}»` : ""}. Al recuperarlo vuelve todo lo que se borró con él.
          {preview.exposure && <span className="mt-2 block font-medium text-warning">Quedará a la vista: {preview.exposure.charAt(0).toLowerCase() + preview.exposure.slice(1)} podrá abrirlo.</span>}
        </p>
      ) : preview.empty ? (
        <p className="text-sm">La nota está vacía: no hay nada que guardar.</p>
      ) : (
        <div className="flex flex-col gap-3 text-sm">
          <dl className="divide-y divide-line rounded-control border border-line">
            <div className="flex gap-3 px-3 py-2.5"><dt className="w-24 shrink-0 text-text-secondary">Carpeta</dt><dd className="min-w-0 font-medium">{folder}{!preview.folder && <span className="font-normal text-text-secondary"> (se crea ahora)</span>}</dd></div>
            <div className="flex gap-3 px-3 py-2.5"><dt className="w-24 shrink-0 text-text-secondary">Cliente</dt><dd className="min-w-0 font-medium">{preview.client ?? <span className="font-normal text-text-secondary">Sin relacionar. Puedes hacerlo en el documento.</span>}</dd></div>
          </dl>
          {preview.exposure && <p className="font-medium text-warning">{preview.exposure} podrá abrirlo.</p>}
          <p className="text-text-secondary">
            Es una copia: cambiarla no cambia la cita. La verá todo el equipo con acceso a Docs. Las notas privadas no se copian.
            {preview.sendsToNotion && " También se enviará a Notion, porque el envío automático está activo."}
          </p>
        </div>
      )}
    </KbDialog>
  );
}
