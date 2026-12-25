"use client";

import { useCallback, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useKbContext } from "@/src/context/KbContext";
import { useToast } from "@/src/context/ToastContext";
import { useConfirm } from "@/src/context/ConfirmContext";
import { KB_RENAMED_EVENT, createKbPage, moveKbPage, renameKbPage, type KbRenamedDetail } from "@/src/lib/kb-client";

export type KbTarget = { id: string; title: string; parentId: string | null; isFolder: boolean; childCount?: number };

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
      if (isFolder) addToast("Carpeta creada", "success");
      return true;
    },
    [addToast, kb, onNavigate, router],
  );

  const move = useCallback(
    async (page: KbTarget, destinationId: string | null): Promise<boolean> => {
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
    [addToast, kb],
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

  return { create, creating, move, rename, remove };
}
