"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Delete02Icon } from "@hugeicons/core-free-icons";
import PageIcon from "@/src/components/kb/PageIcon";
import { ActionMenu, Button, DataList, EmptyState, Enter, ErrorState, PageHeader, Skeleton } from "@/src/components/ui";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useHeader } from "@/src/context/HeaderContext";
import { useKbContext } from "@/src/context/KbContext";
import { useToast } from "@/src/context/ToastContext";
import { kbRequest } from "@/src/lib/kb-client";
import { TRASH_DAYS, trashDaysLeft } from "@/src/lib/kb-trash-plan";

type Row = {
  id: string;
  title: string;
  emoji: string | null;
  iconColor: string | null;
  iconBg: string | null;
  isFolder: boolean;
  deletedAt: string;
  inside: number;
  parent: { id: string; title: string } | null;
  /** Quién de fuera lo vería al recuperarlo. */
  exposure: string | null;
};
type Trash = { rows: Row[]; more: boolean; readAt: Date };

export default function KbTrashPage() {
  const router = useRouter();
  const kb = useKbContext();
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const { setConfig, resetState } = useHeader();
  const [trash, setTrash] = useState<Trash | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    setConfig({ title: "Papelera", pageHeader: true });
    return () => resetState();
  }, []); // eslint-disable-line

  const load = useCallback(async () => {
    const result = await kbRequest<Omit<Trash, "readAt">>("/api/kb/trash", "No se pudo leer la papelera");
    if (result.ok) setTrash({ ...result.data, readAt: new Date() });
    setFailed(!result.ok);
    return result.ok ? result.data.rows : null;
  }, []);
  // Se relee cuando un borrado que esperaba «Deshacer» se hace efectivo.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga de datos: el estado cambia al llegar la respuesta.
    void load();
  }, [load, kb.revision]);

  const nameOf = (row: Row) => row.title || "Sin título";

  const restore = async (shown: Row) => {
    // Se relee: otra persona pudo compartir la carpeta de destino con esta lista ya abierta.
    setBusy(shown.id);
    const rows = await load();
    setBusy(null);
    if (!rows) return addToast("No se recuperó. No se pudo comprobar quién lo vería.", "error");
    const row = rows.find((item) => item.id === shown.id);
    if (!row) return addToast("Ya no está en la papelera", "error");
    if (row.exposure) {
      const ok = await confirm({
        title: `«${nameOf(row)}» quedará a la vista`,
        description: `${row.exposure} podrá abrirla${row.inside > 0 ? ", con todo lo que contiene" : ""}.`,
        confirmText: "Recuperar",
        variant: "warning",
      });
      if (!ok) return;
    }
    setBusy(row.id);
    const result = await kbRequest<{ parentId: string | null }>(`/api/kb/trash/${row.id}`, "No se recuperó", { method: "POST" });
    setBusy(null);
    if (!result.ok) {
      addToast(result.status === 404 ? "Ya no está en la papelera" : result.error, "error");
      return void load();
    }
    addToast(`«${nameOf(row)}» recuperada`, "success", { label: "Abrir", onClick: () => router.push(`/kb/${row.id}`) });
    await kb.syncTree({ type: "create", parentId: result.data.parentId });
  };

  const purge = async (row: Row) => {
    const ok = await confirm({
      title: `Eliminar «${nameOf(row)}» para siempre`,
      description: `${row.inside > 0 ? `Se elimina con lo que tiene dentro (${row.inside}), su texto y su historial.` : "Se eliminan su texto y su historial."} No se puede recuperar.`,
      confirmText: "Eliminar para siempre",
      variant: "danger",
    });
    if (!ok) return;
    setBusy(row.id);
    const result = await kbRequest(`/api/kb/trash/${row.id}`, "No se eliminó", { method: "DELETE" });
    setBusy(null);
    if (!result.ok && result.status !== 404) return addToast(result.error, "error");
    addToast(`«${nameOf(row)}» eliminada para siempre`, "success");
    await load();
  };

  return (
    <main data-kb className="crm-mobile-bottom-clearance min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
      <Enter index={0}>
        <PageHeader title="Papelera" subtitle={`Lo borrado en Docs se guarda ${TRASH_DAYS} días`} actions={<Button variant="secondary" onClick={() => router.push("/kb")}>Volver a Docs</Button>} />
      </Enter>
      <Enter index={1}>
        <section aria-label="Papelera de Docs" className="overflow-hidden rounded-surface border border-line bg-surface-elevated">
          {failed && !trash ? (
            <ErrorState title="No se pudo leer la papelera" onRetry={() => void load()} />
          ) : !trash ? (
            <Skeleton shape="rows" count={3} label="Leyendo la papelera" />
          ) : (
            <DataList
              label="Lo que hay en la papelera"
              rows={trash.rows}
              getKey={(row) => row.id}
              empty={<EmptyState title="La papelera está vacía" body={`Lo que borres en Docs pasa aquí y se puede recuperar durante ${TRASH_DAYS} días.`} />}
              renderRow={(row) => {
                const left = trashDaysLeft(row.deletedAt, trash.readAt);
                return (
                  <div className="flex w-full min-w-0 items-center gap-2">
                    <PageIcon emoji={row.emoji} iconColor={row.iconColor} iconBg={row.iconBg} isFolder={row.isFolder} size={16} block className="shrink-0" />
                    <span className="min-w-0 flex-1 py-1">
                      <span className="block truncate text-sm font-medium text-text-primary">{nameOf(row)}</span>
                      <span className="mt-0.5 block text-xs text-text-secondary">
                        {row.inside > 0 && `Con ${row.inside} dentro · `}
                        {row.parent ? `Vuelve a ${row.parent.title || "Sin título"} · ` : "Vuelve al inicio · "}
                        <span className={left <= 5 ? "font-medium text-warning" : undefined}>{left <= 1 ? "Último día" : `Quedan ${left} días`}</span>
                      </span>
                    </span>
                    <Button size="sm" variant="secondary" loading={busy === row.id} disabled={busy !== null} onClick={() => void restore(row)}>
                      Recuperar<span className="sr-only"> «{nameOf(row)}»</span>
                    </Button>
                    <ActionMenu portal label={`Más acciones de ${nameOf(row)}`} items={[{ key: "purge", label: "Eliminar para siempre", icon: Delete02Icon, tone: "danger", disabled: busy !== null, onSelect: () => void purge(row) }]} />
                  </div>
                );
              }}
            />
          )}
        </section>
        {trash?.more && <p className="mt-3 text-sm text-text-secondary">Se enseñan los {trash.rows.length} borrados más recientes.</p>}
      </Enter>
    </main>
  );
}
