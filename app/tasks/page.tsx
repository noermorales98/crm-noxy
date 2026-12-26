"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, FolderKanbanIcon } from "@hugeicons/core-free-icons";
import { useAiPageContext } from "@/src/components/ai/AskAiButton";
import SearchField from "@/src/components/vault/SearchField";
import TaskDialog from "@/src/components/tasks/TaskDialog";
import TaskItem from "@/src/components/tasks/TaskItem";
import type { TaskRow } from "@/src/components/tasks/task-row";
import { useTaskList } from "@/src/components/tasks/useTaskList";
import { Button, buttonClass, DataList, EmptyState, Enter, ErrorState, FilterBar, PageHeader, Segmented, Skeleton } from "@/src/components/ui";
import { ShortLabel } from "@/src/components/ui/ShortLabel";
import { useHeader } from "@/src/context/HeaderContext";
import { useToast } from "@/src/context/ToastContext";
import { useCreateIntent, type CreatePrefill } from "@/src/hooks/useCreateIntent";
import { useNow } from "@/src/hooks/useNow";
import { resolveTaskFocus } from "@/src/lib/task-focus";
import { groupTasksByDue, searchTasks, sortCompleted } from "@/src/lib/task-list";
import { plural } from "@/src/lib/vault-ui";

/** Completadas que se pintan de una vez; el resto se pide con «Ver más». */
const COMPLETED_PAGE = 50;

const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const byText = (field: (task: TaskRow) => string, asc: boolean) => (a: TaskRow, b: TaskRow) => (asc ? 1 : -1) * field(a).localeCompare(field(b), "es", { sensitivity: "base" });

function TasksContent() {
  useAiPageContext({ page: "tasks", label: "Lista de tareas" });
  const router = useRouter();
  const searchParams = useSearchParams();
  const filterProjectId = searchParams.get("projectId");
  const focusTaskParam = searchParams.get("task");
  const [focusTaskId, setFocusTaskId] = useState<string | null>(null);
  /** Última tarea atendida: buscar otra desde esta misma pantalla también la enfoca. */
  const focusHandled = useRef<string | null>(null);

  const [activeTab, setActiveTab] = useState<"pending" | "completed">("pending");
  const [search, setSearch] = useState("");
  const [completedShown, setCompletedShown] = useState(COMPLETED_PAGE);
  /** `null`: cerrado. `{}`: tarea nueva. Con `task`: editar esa. */
  const [dialog, setDialog] = useState<{ task?: TaskRow; prefill?: CreatePrefill } | null>(null);
  useCreateIntent("tarea", (prefill) => setDialog({ prefill }));

  const now = useNow();
  const { addToast } = useToast();
  const { tasks, loading, loadError, fetchTasks, retry, toggle, postpone, remove, upsert } = useTaskList();
  const { setConfig, resetState, sortField, sortOrder } = useHeader();

  useEffect(() => {
    resetState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // `/tasks?task=<id>`: al cargar, abre la pestaña de esa tarea (una vez por id); id desconocido o fuera del filtro de proyecto se ignora.
  useEffect(() => {
    if (loading || loadError || !focusTaskParam || focusHandled.current === focusTaskParam) return;
    focusHandled.current = focusTaskParam;
    const tab = resolveTaskFocus(tasks, focusTaskParam, filterProjectId);
    if (!tab) return;
    setActiveTab(tab);
    setSearch(""); // Un filtro escrito aquí podría esconder justo esa tarea.
    if (tab === "completed") setCompletedShown(tasks.length);
    setFocusTaskId(focusTaskParam);
  }, [loading, loadError, tasks, focusTaskParam, filterProjectId]);

  // Con la fila ya pintada: desplaza y resalta unos segundos con tokens del sistema.
  useEffect(() => {
    if (!focusTaskId) return;
    const anchor = document.getElementById(`task-${focusTaskId}`);
    const row = anchor?.closest("li");
    if (!anchor || !row) return;
    // Una sola vez: se consume el id para que cambiar de pestaña no repita el salto.
    setFocusTaskId(null);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    // El foco de teclado llega a la tarea; el resaltado es solo fondo (el anillo índigo es del foco).
    anchor.focus({ preventScroll: true });
    const classes = ["bg-surface-sidebar"];
    row.classList.add(...classes);
    window.setTimeout(() => row.classList.remove(...classes), 3000);
  }, [focusTaskId]);

  useEffect(() => {
    setConfig({
      title: "Tareas",
      sortOptions: [
        { label: "Fecha límite", value: "dueDate" },
        { label: "Título", value: "title" },
        { label: "Fecha de creación", value: "createdAt" },
        { label: "Proyecto", value: "project" },
      ],
      pageHeader: true,
    });
    return () => setConfig({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // El filtro de proyecto manda sobre todo: también sobre los números de las pestañas.
  const inScope = useMemo(() => (filterProjectId ? tasks.filter((task) => task.project?.id === filterProjectId) : tasks), [tasks, filterProjectId]);
  const pending = useMemo(() => inScope.filter((task) => !task.isCompleted), [inScope]);
  const completed = useMemo(() => inScope.filter((task) => task.isCompleted), [inScope]);
  const severalPeople = useMemo(() => new Set(tasks.map((task) => task.assignedTo?.email).filter(Boolean)).size > 1, [tasks]);

  const dueGroups = useMemo(() => groupTasksByDue(pending, now, zone()), [pending, now]);
  const countOf = (key: string) => dueGroups.find((group) => group.key === key)?.items.length ?? 0;
  const urgent = [countOf("overdue") && plural(countOf("overdue"), "vencida", "vencidas"), countOf("today") && `${countOf("today")} para hoy`].filter(Boolean).join(" · ");
  const subtitle = loading ? "Cargando tareas…" : loadError && tasks.length === 0 ? undefined : urgent || (pending.length ? "Nada vencido ni para hoy" : "Todo al día");

  const found = useMemo(() => searchTasks(activeTab === "completed" ? completed : pending, search), [activeTab, completed, pending, search]);
  const groups = useMemo((): { key: string; label: string | null; items: TaskRow[] }[] => {
    const asc = sortOrder === "asc";
    if (sortField === "title") return [{ key: "all", label: null, items: [...found].sort(byText((task) => task.title, asc)) }];
    if (sortField === "createdAt") return [{ key: "all", label: null, items: [...found].sort(byText((task) => task.createdAt, asc)) }];
    if (sortField === "project") return [{ key: "all", label: null, items: [...found].sort(byText((task) => task.project?.name ?? "", asc)) }];
    if (activeTab === "completed" && !sortField) return [{ key: "all", label: null, items: sortCompleted(found) }];
    const byDue = groupTasksByDue(found, now, zone());
    // En «Completadas» no hay urgencia que separar: una sola lista por fecha límite.
    if (activeTab === "completed") {
      const dated = byDue.filter((group) => group.key !== "none").flatMap((group) => group.items);
      return [{ key: "all", label: null, items: [...(asc ? dated : dated.reverse()), ...byDue.filter((group) => group.key === "none").flatMap((group) => group.items)] }];
    }
    if (!sortField || asc) return byDue;
    return [...byDue.filter((group) => group.key !== "none").reverse().map((group) => ({ ...group, items: [...group.items].reverse() })), ...byDue.filter((group) => group.key === "none")];
  }, [found, activeTab, sortField, sortOrder, now]);

  function onSaved(saved: TaskRow) {
    const isNew = !dialog?.task;
    upsert(saved);
    setDialog(null);
    // Con el filtro de proyecto puesto, una tarea de otro proyecto no saldría en la lista: se dice.
    const outside = Boolean(filterProjectId) && saved.project?.id !== filterProjectId;
    const done = isNew ? "Tarea creada." : "Cambios guardados.";
    addToast(outside ? `${done} No es de este proyecto.` : done, "success", outside ? { label: "Ver todas", onClick: () => router.push("/tasks") } : undefined);
    if (isNew) {
      setActiveTab("pending");
      setSearch("");
    }
  }

  const renderRow = (task: TaskRow) => (
    <TaskItem task={task} now={now} hideProject={Boolean(filterProjectId)} showAssignee={severalPeople} onToggle={toggle} onEdit={(row) => setDialog({ task: row })} onPostpone={postpone} onRemove={remove} />
  );

  const newTask = <Button onClick={() => setDialog({})}>Crear tarea</Button>;
  const empty = search.trim() ? (
    <EmptyState title="Sin resultados" body={`Ninguna tarea ${activeTab === "pending" ? "pendiente" : "completada"} coincide con «${search.trim()}».`} action={<Button variant="secondary" onClick={() => setSearch("")}>Borrar búsqueda</Button>} />
  ) : activeTab === "pending" ? (
    <EmptyState title="Sin tareas pendientes" body={filterProjectId ? "Este proyecto no tiene tareas por hacer." : "Todo al día. Apunta aquí lo siguiente que haya que hacer."} action={newTask} />
  ) : (
    <EmptyState title="Sin tareas completadas" body="Las que completes quedan aquí, por si quieres recuperarlas." />
  );

  const limit = activeTab === "completed" ? completedShown : Number.POSITIVE_INFINITY;
  const hidden = Math.max(0, found.length - limit);
  const projectName = inScope.find((task) => task.project)?.project?.name;

  return (
    <>
      <main className="crm-mobile-bottom-clearance flex-1 min-h-0 overflow-x-hidden overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
        <Enter index={0}>
          <PageHeader
            subtitleOnMobile
            title="Tareas"
            subtitle={subtitle}
            actions={
              <>
                <Link href="/projects" className={buttonClass({ variant: "outline", className: "max-sm:hidden" })}>
                  <HugeiconsIcon icon={FolderKanbanIcon} size={16} aria-hidden="true" />
                  Proyectos
                </Link>
                <Button onClick={() => setDialog({})}>
                  <HugeiconsIcon icon={Add01Icon} size={16} aria-hidden="true" />
                  <ShortLabel verb="Nueva" noun="tarea" />
                </Button>
              </>
            }
          />
        </Enter>

        <Enter index={1}>
          <FilterBar
            search={<SearchField value={search} onChange={setSearch} label="Buscar tareas" placeholder="Buscar por título, proyecto o contacto" />}
            segments={
              <Segmented
                label="Estado de las tareas"
                value={activeTab}
                onChange={(value) => setActiveTab(value as "pending" | "completed")}
                options={[
                  { value: "pending", label: loading ? "Pendientes" : `Pendientes · ${pending.length}` },
                  { value: "completed", label: loading ? "Completadas" : `Completadas · ${completed.length}` },
                ]}
              />
            }
            actions={
              filterProjectId ? (
                <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-text-secondary-strong">
                  <span className="min-w-0 break-words">{projectName ? `Solo el proyecto «${projectName}»` : "Solo un proyecto"}</span>
                  <Link href="/tasks" className="inline-flex min-h-11 items-center font-semibold text-action-ink hover:underline lg:min-h-8">
                    Ver todas
                  </Link>
                </div>
              ) : undefined
            }
          />
        </Enter>

        <Enter index={2}>
          {loading ? (
            <div className="overflow-hidden rounded-surface border border-line bg-surface-elevated">
              <Skeleton shape="rows" count={6} label="Cargando tareas" />
            </div>
          ) : loadError && tasks.length === 0 ? (
            <div className="rounded-surface border border-line bg-surface-elevated">
              <ErrorState
                title={loadError}
                onRetry={retry}
              />
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              {loadError && (
                <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-warning-soft px-3 py-2 text-sm text-warning">
                  <span>Esta lista puede no estar al día. {loadError}</span>
                  <Button size="sm" variant="outline" onClick={() => void fetchTasks()}>Reintentar</Button>
                </div>
              )}
              {found.length === 0 ? (
                <section className="overflow-hidden rounded-surface border border-line bg-surface-elevated">{empty}</section>
              ) : (
                groups.map((group) => (
                  <section key={group.key} aria-label={group.label ?? (activeTab === "pending" ? "Tareas pendientes" : "Tareas completadas")}>
                    {group.label && (
                      <h2 className="mb-2 flex items-baseline gap-2 px-1 text-sm font-semibold text-text-primary">
                        {group.label}
                        <span className="text-xs font-normal tabular-nums text-text-secondary">{group.items.length}</span>
                      </h2>
                    )}
                    <div className="overflow-hidden rounded-surface border border-line bg-surface-elevated">
                      <DataList label={group.label ?? "Tareas"} rows={group.items.slice(0, limit)} getKey={(task) => task.id} empty={empty} renderRow={renderRow} />
                    </div>
                  </section>
                ))
              )}
              {hidden > 0 && (
                <div className="flex justify-center">
                  <Button variant="secondary" onClick={() => setCompletedShown((shown) => shown + COMPLETED_PAGE)}>Ver más ({hidden})</Button>
                </div>
              )}
            </div>
          )}
        </Enter>
      </main>

      {dialog && <TaskDialog key={dialog.task?.id ?? "new"} task={dialog.task ?? null} prefill={dialog.prefill} projectId={filterProjectId} onClose={() => setDialog(null)} onSaved={onSaved} />}
    </>
  );
}

export default function TasksPage() {
  return (
    <Suspense fallback={<div className="px-4 py-5 sm:px-6 sm:py-6"><div className="overflow-hidden rounded-surface border border-line bg-surface-elevated"><Skeleton shape="rows" count={6} label="Cargando tareas" /></div></div>}>
      <TasksContent />
    </Suspense>
  );
}
