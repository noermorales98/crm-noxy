"use client";

import { useState } from "react";
import { Block, Switch } from "@/src/components/ui";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useToast } from "@/src/context/ToastContext";
import { useLoad } from "@/src/hooks/useLoad";
import { vaultRequest } from "@/src/lib/vault-ui";

type State = { available: false } | { available: true; enabled: boolean };
const ENDPOINT = "/api/settings/project-sync";

/** Subida automática de la documentación del proyecto a GitHub. Solo se pinta con el CRM abierto en el equipo de la dueña. */
export function ProjectSyncSettings() {
  const { data, setData } = useLoad<State>("leer la sincronización", ENDPOINT);
  const { confirm } = useConfirm();
  const { addToast } = useToast();
  const [busy, setBusy] = useState(false);
  if (!data?.available) return null;

  const change = async (enabled: boolean) => {
    if (
      enabled &&
      !(await confirm({
        title: "¿Subir los documentos solos?",
        description: "Lo que cambie en 02-DOCS/wiki y 01-TOOLS se subirá a la rama rsc/knowledge de GitHub sin preguntar. Si el repositorio es público, cualquiera podrá leerlo.",
        confirmText: "Activar",
        variant: "warning",
      }))
    ) return;
    setBusy(true);
    const result = await vaultRequest<State>("cambiar la sincronización", ENDPOINT, "PUT", { enabled });
    setBusy(false);
    if (!result.ok) return addToast(result.error, "error");
    setData(() => result.data);
    addToast(enabled ? "Sincronización activada" : "Sincronización desactivada", "success");
  };

  return (
    <Block title="Documentación del proyecto en GitHub">
      <div className="flex items-start gap-4 px-4 py-4 sm:px-5">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-text-primary">Subir los cambios automáticamente</p>
          <p className="mt-1 text-sm text-text-secondary">
            {data.enabled ? "Activada: las notas de desarrollo se suben solas a GitHub." : "Desactivada: las notas de desarrollo se quedan en tu equipo hasta que las subas."} No afecta a Docs ni a tus clientes.
          </p>
          <p className="mt-1 text-xs text-text-secondary">Solo aparece con el CRM abierto en este equipo. Lo ya subido no se borra.</p>
        </div>
        <Switch checked={data.enabled} disabled={busy} onChange={(next) => void change(next)} label="Subir la documentación del proyecto a GitHub automáticamente" />
      </div>
    </Block>
  );
}
