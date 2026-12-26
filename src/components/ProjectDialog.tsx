"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ProjectBasics, ProjectLinks, useProjectForm } from "@/src/components/ProjectFields";
import FormError from "@/src/components/vault/FormError";
import { Button, Dialog } from "@/src/components/ui";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useToast } from "@/src/context/ToastContext";
import type { ProjectInfo } from "@/src/lib/project-ui";
import { vaultRequest } from "@/src/lib/vault-ui";

type ProjectDialogProps =
  /** Editar uno que ya existe. */
  | { project: ProjectInfo; name?: undefined; onCreated?: undefined; onClose: () => void }
  /** Crear uno nuevo, con `name` ya escrito si viene del buscador. */
  | { project?: undefined; name?: string; onCreated: (project: { id: string }) => void; onClose: () => void };

/** Crear un proyecto o editar sus datos: nombre, descripción, icono y con quién está vinculado. */
export default function ProjectDialog({ project, name, onCreated, onClose }: ProjectDialogProps) {
  const router = useRouter();
  const { confirm } = useConfirm();
  const { addToast } = useToast();
  const fields = useProjectForm(project ?? null, name);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dirty = Object.keys(fields.changes).length > 0;

  async function close() {
    if (dirty && !(await confirm({ title: project ? "¿Descartar los cambios?" : "¿Descartar lo escrito?", description: project ? "Los cambios de este proyecto no se han guardado." : "El proyecto no se ha creado.", confirmText: "Descartar", cancelText: "Seguir editando", variant: "warning" }))) return;
    onClose();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving || !fields.check()) return;
    if (project && !dirty) return onClose();
    setError("");
    setSaving(true);
    const result = project
      ? await vaultRequest<{ id: string }>("guardar el proyecto", `/api/projects/${project.id}`, "PUT", { fields: fields.changes })
      : await vaultRequest<{ id: string }>("crear el proyecto", "/api/projects", "POST", fields.form);
    setSaving(false);
    if (!result.ok) return setError(result.error);
    if (!project) return onCreated(result.data);
    addToast("Cambios guardados.", "success");
    onClose();
    router.refresh();
  }

  return (
    <Dialog
      wide
      title={project ? "Editar proyecto" : "Nuevo proyecto"}
      busy={saving}
      onClose={() => void close()}
      footer={
        <>
          <Button variant="ghost" disabled={saving} onClick={() => void close()}>Cancelar</Button>
          <Button type="submit" form={`${fields.id}-form`} loading={saving}>{project ? "Guardar cambios" : "Crear proyecto"}</Button>
        </>
      }
    >
      <form id={`${fields.id}-form`} onSubmit={submit} noValidate className="flex flex-col gap-4">
        <ProjectBasics fields={fields} />
        <ProjectLinks fields={fields} className="sm:grid-cols-2" />
        <FormError>{error}</FormError>
      </form>
    </Dialog>
  );
}
