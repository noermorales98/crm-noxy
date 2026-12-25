"use client";

import { useCallback, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useKbContext } from "@/src/context/KbContext";
import { useToast } from "@/src/context/ToastContext";
import { useConfirm } from "@/src/context/ConfirmContext";
import { KB_RENAMED_EVENT, createKbPage, moveKbPage, kbRequest, renameKbPage, type KbRenamedDetail } from "@/src/lib/kb-client";
import { kbNewExposure, kbSharedThrough, type KbListRow } from "@/src/lib/kb-list";

export type KbTarget = { id: string; title: string; parentId: string | null; isFolder: boolean; childCount?: number };

/** Todas las páginas tal como están ahora: decidir si algo queda a la vista de un cliente no se hace con datos viejos. */
async function readPages(): Promise<Map<string, KbListRow> | null> {
  const result = await kbRequest<KbListRow[]>("/api/kb?all=true", "No se pudo comprobar quién la verá");
  return result.ok ? new Map(result.data.map((page) => [page.id, page])) : null;
}

/** Qué pasa al borrar, con las mismas palabras en todos los sitios. */
export function deleteWarning({ isFolder, childCount }: Pick<KbTarget, "isFolder" | "childCount">): string {
  const kept =
    childCount === undefined
      ? "Lo que haya dentro no se borra: pasa al inicio de Docs."
      : childCount > 0
        ? `Lo que tiene dentro (${childCount}) no se borra: pasa al inicio de Docs.`
        : "";
  const lost = isFolder ? "Se borra la carpeta y su enlace compartido." : "Se borran el texto, su historial y su enlace compartido.";
  return [lost, kept, "Tendrás unos segundos para deshacerlo; después no se puede recuperar."].filter(Boolean).join(" ");
}

/**
 * Crear, mover, renombrar y borrar en Docs. Una sola versión para el inicio, las carpetas, el árbol y el editor:
 * cada fallo se avisa con «Reintentar» y las listas solo cambian con lo que el servidor aceptó.
 */
export function useKbActions({ onNavigate }: { onNavigate?: () => void } = {}) {
  const router = useRouter();
  const pathname = usePathname();
  const kb = useKbContext();
  const { addToast, dismissToast } = useToast();
  const { confirm } = useConfirm();
  const [creating, setCreating] = useState(false);

  const create = useCallback(
    async function attempt(isFolder: boolean, parentId: string | null = null): Promise<boolean> {
      setCreating(true);
      const result = await createKbPage({ isFolder, parentId });
      setCreating(false);
      if (!result.ok) {
        addToast(result.error, "error", { label: "Reintentar", onClick: () => void attempt(isFolder, parentId) });
        return false;
      }
      if (!isFolder) {
        onNavigate?.();
        router.push(`/kb/${result.data.id}`);
      }
      await kb.syncTree({ type: "create", parentId });
      if (parentId) await kb.ensureExpanded([parentId]);
      const pages = parentId ? await readPages() : null;
      const sharedBy = pages && kbSharedThrough(pages, parentId).at(-1);
      if (parentId && !pages) addToast("Creada. No se pudo comprobar si esa carpeta está compartida", "info");
      else if (sharedBy) addToast(`Quien tenga el enlace de «${sharedBy.title || "Sin título"}» podrá abrirla`, "info");
      else if (isFolder) addToast("Carpeta creada", "success");
      return true;
    },
    [addToast, kb, onNavigate, router],
  );

  /**
   * Antes de mover a un sitio que se abre con un enlace, lo dice y pregunta. «no» es que la persona lo dejó;
   * «failed», que no se pudo comprobar y por eso no se mueve.
   */
  const allowExposure = useCallback(
    async (id: string, destinationId: string | null): Promise<"yes" | "no" | "failed"> => {
      if (!destinationId) return "yes";
      const pages = await readPages();
      if (!pages) return "failed";
      const sharedBy = kbNewExposure(pages, id, destinationId);
      if (!sharedBy) return "yes";
      const page = pages.get(id);
      const ok = await confirm({
        title: `«${page?.title || "Sin título"}» quedará a la vista`,
        description: `Quien tenga el enlace de «${sharedBy.title || "Sin título"}» podrá abrirla${page?.isFolder ? ", con todo lo que contiene" : ""}.`,
        confirmText: "Mover y compartir",
        variant: "warning",
      });
      return ok ? "yes" : "no";
    },
    [confirm],
  );

  const move = useCallback(
    async (page: KbTarget, destinationId: string | null): Promise<boolean> => {
      const allowed = await allowExposure(page.id, destinationId);
      if (allowed === "failed") addToast("No se movió: no se pudo comprobar quién la verá", "error");
      if (allowed !== "yes") return false;
      const result = await moveKbPage(page.id, destinationId, 0);
      if (!result.ok) {
        const detail = (result.body as { error?: string } | undefined)?.error;
        addToast(detail && result.status === 400 ? detail : result.error, "error");
        return false;
      }
      if (page.parentId) kb.invalidateChildren(page.parentId);
      await kb.syncTree({ type: "create", parentId: destinationId });
      addToast("Movido", "success");
      return true;
    },
    [addToast, allowExposure, kb],
  );

  const rename = useCallback(
    async (page: KbTarget, title: string): Promise<boolean> => {
      const result = await renameKbPage(page.id, title);
      if (!result.ok) {
        addToast(result.error, "error");
        return false;
      }
      window.dispatchEvent(new CustomEvent<KbRenamedDetail>(KB_RENAMED_EVENT, { detail: { id: page.id, title } }));
      await kb.syncTree({ type: "update", id: page.id, patch: { title } });
      kb.notifyChanged();
      return true;
    },
    [addToast, kb],
  );

  const remove = useCallback(
    async (page: KbTarget) => {
      const name = page.title || "Sin título";
      const ok = await confirm({
        title: page.isFolder ? `Eliminar la carpeta «${name}»` : `Eliminar «${name}»`,
        description: deleteWarning(page),
        confirmText: "Eliminar",
        variant: "danger",
      });
      if (!ok) return;
      if (pathname === `/kb/${page.id}`) {
        onNavigate?.();
        router.push(page.parentId ? `/kb/${page.parentId}` : "/kb");
      }
      const toastId = `kb-undo-${page.id}`;
      const retry = () => {
        kb.removeWithUndo(
          page,
          () => addToast(`No se eliminó «${name}»`, "error", { label: "Reintentar", onClick: retry }),
          // Se acabó el plazo: «Deshacer» ya no puede cumplir y se quita.
          () => dismissToast(toastId),
        );
      };
      retry();
      addToast(`«${name}» eliminada`, "info", { id: toastId, label: "Deshacer", onClick: () => { kb.undoRemove(page.id); dismissToast(toastId); } });
    },
    [addToast, confirm, dismissToast, kb, onNavigate, pathname, router],
  );

  return { create, creating, allowExposure, move, rename, remove };
}
