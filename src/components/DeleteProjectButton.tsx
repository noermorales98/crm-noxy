"use client";

import { useConfirm } from "@/src/context/ConfirmContext";
import { useToast } from "@/src/context/ToastContext";
import { HugeiconsIcon } from "@hugeicons/react";
import { Delete01Icon } from "@hugeicons/core-free-icons";
import { useRouter } from "next/navigation";
import { ActionMenu } from "@/src/components/ui";

export default function DeleteProjectButton({
  projectId,
  projectName,
  onDeleted,
}: {
  projectId: string;
  projectName: string;
  /** La lista que pidió los datos en el cliente los quita aquí; `router.refresh()` no la recarga. */
  onDeleted?: () => void;
}) {
  const { confirm } = useConfirm();
  const { addToast } = useToast();
  const router = useRouter();

  const handleDelete = async () => {
    const ok = await confirm({
      title: "Eliminar Proyecto",
      description: `¿Estás seguro de que quieres eliminar el proyecto '${projectName}'? Esto no se puede deshacer.`,
      confirmText: "Eliminar",
      cancelText: "Cancelar",
      variant: "danger"
    });

    if (!ok) return;

    try {
      const res = await fetch(`/api/projects/${projectId}`, { method: "DELETE" });
      if (res.ok) {
        addToast("Proyecto eliminado", "success");
        onDeleted?.();
        router.refresh(); // Refresh the server component
      } else {
        const data = await res.json();
        addToast(data.error || "Error al eliminar", "error");
      }
    } catch {
      addToast("Error de conexión", "error");
    }
  };

  // Eliminar vive en el menú «⋯» de la fila (no a la vista), para no tocarlo por error en el móvil.
  return (
    <ActionMenu
      portal
      label={`Más acciones de ${projectName}`}
      items={[{ key: "delete", label: "Eliminar proyecto", icon: Delete01Icon, tone: "danger", onSelect: () => void handleDelete() }]}
    />
  );
}
