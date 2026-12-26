"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import FormError from "@/src/components/vault/FormError";
import { Button, Dialog, ErrorState, Skeleton } from "@/src/components/ui";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useToast } from "@/src/context/ToastContext";
import { useLoad } from "@/src/hooks/useLoad";
import { input as inputCls } from "@/src/lib/crm-ui";
import { vaultRequest } from "@/src/lib/vault-ui";

type ShareData = { isPublic: boolean; publicToken: string | null; url: string };

/** Ventana «Compartir»: enlace público de solo lectura del proyecto. */
export default function ProjectSharePanel({ projectId, onClose }: { projectId: string; onClose: () => void }) {
  const router = useRouter();
  const { confirm } = useConfirm();
  const { addToast } = useToast();
  const { data: share, error: loadError, loading, retry, setData } = useLoad<ShareData>("comprobar si el proyecto está compartido", `/api/projects/${projectId}/share`);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const url = share?.isPublic && share.publicToken ? `${window.location.origin}/proyecto/${share.publicToken}` : "";

  async function patch(action: string, body: { isPublic?: boolean; regenerateToken?: boolean }, done: string) {
    setError("");
    setSaving(true);
    const result = await vaultRequest<ShareData>(action, `/api/projects/${projectId}/share`, "PATCH", body);
    setSaving(false);
    if (!result.ok) return setError(result.error);
    setData(() => result.data);
    addToast(done, "success");
    router.refresh();
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      addToast("Enlace copiado.", "success");
    } catch {
      addToast("No se pudo copiar. Selecciona el enlace y cópialo a mano.", "error");
    }
  }

  async function regenerate() {
    const ok = await confirm({ title: "¿Cambiar el enlace?", description: "El enlace actual deja de abrir para todos los que lo tienen. Tendrás que enviarles el nuevo.", confirmText: "Cambiar enlace", cancelText: "Conservar el actual", variant: "warning" });
    if (ok) await patch("cambiar el enlace", { regenerateToken: true }, "Enlace nuevo listo. El anterior ya no abre.");
  }

  const activate = (fresh: boolean) => void patch("activar el enlace", { isPublic: true, ...(fresh ? { regenerateToken: true } : {}) }, "Enlace público activado.");

  return (
    <Dialog
      title="Compartir proyecto"
      busy={saving}
      onClose={onClose}
      footer={
        share?.isPublic ? (
          <>
            <Button variant="ghost" disabled={saving} onClick={() => void patch("desactivar el enlace", { isPublic: false }, "Enlace desactivado. Ya no abre.")}>Desactivar</Button>
            <Button variant="outline" disabled={saving} onClick={() => void regenerate()}>Cambiar enlace</Button>
            <Button onClick={() => void copy()}>Copiar enlace</Button>
          </>
        ) : share ? (
          <>
            {share.publicToken && <Button variant="outline" disabled={saving} onClick={() => activate(false)}>Activar el mismo enlace</Button>}
            <Button loading={saving} onClick={() => activate(Boolean(share.publicToken))}>{share.publicToken ? "Activar uno nuevo" : "Activar enlace público"}</Button>
          </>
        ) : undefined
      }
    >
      {loading ? (
        <Skeleton shape="rows" count={2} label="Comprobando si está compartido" />
      ) : !share ? (
        <ErrorState title={loadError} onRetry={retry} />
      ) : (
        <div className="flex flex-col gap-4 text-sm text-text-secondary-strong">
          {share.isPublic ? (
            <div className="flex flex-col gap-1.5">
              <label htmlFor="project-share-url" className="font-semibold text-text-primary">Enlace público, solo lectura</label>
              <input id="project-share-url" readOnly value={url} onFocus={(event) => event.target.select()} className={inputCls} />
            </div>
          ) : (
            <p>{share.publicToken ? "El enlace está desactivado. Si activas el mismo, vuelve a abrir para quien ya lo tenía." : "Crea un enlace de solo lectura para enseñar el proyecto sin dar acceso al CRM."}</p>
          )}
          <div className="rounded-control bg-warning-soft px-3 py-2.5 text-warning">
            <p className="font-semibold">Cualquiera con el enlace ve:</p>
            <ul className="mt-1 list-disc pl-5">
              <li>nombre, correo, teléfono y respuestas de quienes se registraron</li>
              <li>todas las tareas, con sus notas</li>
              <li>la descripción y los docs vinculados, con lo que hay dentro de las carpetas</li>
            </ul>
          </div>
          <p>No se ven el correo, el historial ni la bóveda.</p>
          <FormError>{error}</FormError>
        </div>
      )}
    </Dialog>
  );
}
