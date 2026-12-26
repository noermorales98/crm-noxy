"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Delete02Icon, FileAddIcon, FolderAddIcon, FolderTransferIcon, PencilEdit01Icon, TextFontIcon } from "@hugeicons/core-free-icons";
import { ActionMenu, type ActionMenuItem } from "@/src/components/ui";
import { KbMoveDialog } from "@/src/components/kb/KbMoveDialog";
import { KbRemoveDialog } from "@/src/components/kb/KbRemoveDialog";
import { KbRenameDialog } from "@/src/components/kb/KbRenameDialog";
import { useKbActions, type KbTarget } from "@/src/hooks/useKbActions";

/** Acciones de una página o carpeta: las mismas en el inicio, dentro de una carpeta y en el árbol lateral. */
export function KbItemMenu({ page, withCreate = false, onNavigate }: { page: KbTarget; withCreate?: boolean; onNavigate?: () => void }) {
  const router = useRouter();
  const { create, move, rename, remove } = useKbActions({ onNavigate });
  const [dialog, setDialog] = useState<"move" | "rename" | "remove" | null>(null);

  const items: ActionMenuItem[] = [
    ...(withCreate ? [{ key: "page", label: "Nueva página dentro", icon: FileAddIcon, onSelect: () => void create(false, page.id) }] : []),
    ...(withCreate && page.isFolder ? [{ key: "folder", label: "Nueva carpeta dentro", icon: FolderAddIcon, onSelect: () => void create(true, page.id) }] : []),
    ...(page.isFolder
      ? []
      : [{ key: "edit", label: "Editar", icon: PencilEdit01Icon, onSelect: () => { onNavigate?.(); router.push(`/kb/${page.id}?editar=1`); } }]),
    { key: "rename", label: "Renombrar", icon: TextFontIcon, onSelect: () => setDialog("rename") },
    { key: "move", label: "Mover", icon: FolderTransferIcon, onSelect: () => setDialog("move") },
    { key: "delete", label: "Eliminar", icon: Delete02Icon, tone: "danger" as const, onSelect: () => setDialog("remove") },
  ];

  return (
    <>
      <ActionMenu portal label={`Acciones de ${page.title || "Sin título"}`} items={items} />
      {dialog === "move" && <KbMoveDialog page={page} onMove={(destinationId) => move(page, destinationId)} onClose={() => setDialog(null)} />}
      {dialog === "rename" && <KbRenameDialog page={page} onRename={(title) => rename(page, title)} onClose={() => setDialog(null)} />}
      {dialog === "remove" && <KbRemoveDialog page={page} onRemove={(withContents, insideIds) => remove(page, withContents, insideIds)} onClose={() => setDialog(null)} />}
    </>
  );
}
