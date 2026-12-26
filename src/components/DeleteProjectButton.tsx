"use client";

import { useConfirm } from "@/src/context/ConfirmContext";
import { useToast } from "@/src/context/ToastContext";
import { Delete01Icon } from "@hugeicons/core-free-icons";
import { ActionMenu } from "@/src/components/ui";
import { vaultRequest } from "@/src/lib/vault-ui";

/** Pregunta, borra y avisa. Devuelve si el proyecto ya no existe. */
export function useDeleteProject() {
  const { confirm } = useConfirm();
  const { addToast } = useToast();

  return async (projectId: string, projectName: string) => {
    const ok = await confirm({
      title: `Eliminar «${projectName}»`,
      description:
        "Se borran su historial, con todas sus notas, y su enlace público deja de abrir. Las tareas, los docs, los formularios y las campañas se conservan, pero quedan sin proyecto. No se puede deshacer.",
      confirmText: "Eliminar proyecto",
      cancelText: "Conservar",
      variant: "danger",
    });
    if (!ok) return false;
    const result = await vaultRequest("eliminar el proyecto", `/api/projects/${projectId}`, "DELETE");
    // Si otra persona ya lo borró, el resultado es el que se quería.
    if (!result.ok && result.status !== 404) {
      addToast(result.error, "error");
      return false;
    }
    addToast("Proyecto eliminado.", "success");
    return true;
  };
}

export default function DeleteProjectButton({
  projectId,
  projectName,
  onDeleted,
}: {
  projectId: string;
  projectName: string;
  /** La lista pidió los datos en el cliente: los quita aquí. */
  onDeleted?: () => void;
}) {
  const deleteProject = useDeleteProject();

  // Eliminar vive en el menú «⋯» de la fila (no a la vista), para no tocarlo por error en el móvil.
  return (
    <ActionMenu
      portal
      label={`Más acciones de ${projectName}`}
      items={[
        {
          key: "delete",
          label: "Eliminar proyecto",
          icon: Delete01Icon,
          tone: "danger",
          onSelect: () => void deleteProject(projectId, projectName).then((deleted) => deleted && onDeleted?.()),
        },
      ]}
    />
  );
}
