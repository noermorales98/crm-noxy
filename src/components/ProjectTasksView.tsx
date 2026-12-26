"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import TaskDialog from "@/src/components/tasks/TaskDialog";
import TaskItem from "@/src/components/tasks/TaskItem";
import type { TaskRow } from "@/src/components/tasks/task-row";
import { useTaskList } from "@/src/components/tasks/useTaskList";
import { Button, DataList, EmptyState, ErrorState, Segmented, Skeleton } from "@/src/components/ui";
import { useToast } from "@/src/context/ToastContext";
import { useNow } from "@/src/hooks/useNow";
import { projectSection } from "@/src/lib/project-ui";
import { groupTasksByDue, sortCompleted } from "@/src/lib/task-list";

/** Completadas que se pintan de una vez. */
const COMPLETED_PAGE = 50;
const PANEL = "overflow-hidden rounded-surface border border-line bg-surface-elevated";

export default function ProjectTasksView({ projectId }: { projectId: string }) {
  const router = useRouter();
  const now = useNow();
  const { addToast } = useToast();
  const { tasks, loading, loadError, fetchTasks, retry, toggle, postpone, remove, upsert } = useTaskList({ projectId, onChange: () => router.refresh() });
  const [tab, setTab] = useState<"pending" | "completed">("pending");
  const [shown, setShown] = useState(COMPLETED_PAGE);
  const [dialog, setDialog] = useState<{ task?: TaskRow } | null>(null);

  const pending = useMemo(() => tasks.filter((task) => !task.isCompleted), [tasks]);
  const completed = useMemo(() => sortCompleted(tasks.filter((task) => task.isCompleted)), [tasks]);
  const severalPeople = useMemo(() => new Set(tasks.map((task) => task.assignedTo?.email).filter(Boolean)).size > 1, [tasks]);
  const groups = useMemo(
    () =>
      tab === "completed"
        ? [{ key: "completed", label: "", items: completed.slice(0, shown) }]
        : groupTasksByDue(pending, now, Intl.DateTimeFormat().resolvedOptions().timeZone).filter((group) => group.items.length > 0),
    [tab, completed, shown, pending, now],
  );
  const isEmpty = tab === "pending" ? pending.length === 0 : completed.length === 0;
  const hidden = tab === "completed" ? Math.max(0, completed.length - shown) : 0;

  function onSaved(saved: TaskRow) {
    const isNew = !dialog?.task;
    const done = isNew ? "Tarea creada." : "Cambios guardados.";
    upsert(saved);
    setDialog(null);
    if (isNew) setTab("pending");
    addToast(saved.project?.id === projectId ? done : `${done} No es de este proyecto.`, "success");
  }

  const empty =
    tab === "pending" ? (
      <EmptyState title="Sin tareas pendientes" body="Apunta aquí lo siguiente que haya que hacer." action={<Button onClick={() => setDialog({})}>Crear tarea</Button>} />
    ) : (
      <EmptyState title="Sin tareas completadas" body="Las que completes quedan aquí, por si quieres recuperarlas." />
    );

  return (
    <div className={projectSection}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented
          label="Estado de las tareas"
          value={tab}
          onChange={(value) => setTab(value as "pending" | "completed")}
          options={[
            { value: "pending", label: loading ? "Pendientes" : `Pendientes · ${pending.length}` },
            { value: "completed", label: loading ? "Completadas" : `Completadas · ${completed.length}` },
          ]}
        />
        <Button onClick={() => setDialog({})}>Nueva tarea</Button>
      </div>

      {loading ? (
        <div className={PANEL}><Skeleton shape="rows" count={5} label="Cargando tareas" /></div>
      ) : loadError && tasks.length === 0 ? (
        <div className={PANEL}><ErrorState title={loadError} onRetry={retry} /></div>
      ) : (
        <>
          {loadError && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-warning-soft px-3 py-2 text-sm text-warning">
              <span>Esta lista puede no estar al día. {loadError}</span>
              <Button size="sm" variant="outline" onClick={() => void fetchTasks()}>Reintentar</Button>
            </div>
          )}
          {isEmpty ? (
            <section className={PANEL}>{empty}</section>
          ) : (
            groups.map((group) => (
              <section key={group.key} aria-label={group.label || "Tareas completadas"}>
                {group.label && (
                  <h2 className="mb-1.5 flex items-baseline gap-2 px-1 text-sm font-semibold text-text-primary">
                    {group.label}
                    <span className="text-xs font-normal tabular-nums text-text-secondary">{group.items.length}</span>
                  </h2>
                )}
                <div className={PANEL}>
                  <DataList
                    label={group.label || "Tareas completadas"}
                    rows={group.items}
                    getKey={(task) => task.id}
                    empty={empty}
                    renderRow={(task) => (
                      <TaskItem hideProject task={task} now={now} showAssignee={severalPeople} onToggle={toggle} onEdit={(row) => setDialog({ task: row })} onPostpone={postpone} onRemove={remove} />
                    )}
                  />
                </div>
              </section>
            ))
          )}
          {hidden > 0 && (
            <Button variant="secondary" className="self-center" onClick={() => setShown((count) => count + COMPLETED_PAGE)}>Ver más ({hidden})</Button>
          )}
        </>
      )}

      {dialog && <TaskDialog task={dialog.task ?? null} projectId={projectId} onClose={() => setDialog(null)} onSaved={onSaved} />}
    </div>
  );
}
