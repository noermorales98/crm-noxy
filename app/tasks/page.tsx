"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, BrowserIcon, Building04Icon, Calendar01Icon, Delete01Icon, FolderKanbanIcon, PencilEdit01Icon, PipelineIcon, Tick01Icon, UserIcon } from "@hugeicons/core-free-icons";
import { useAiPageContext } from "@/src/components/ai/AskAiButton";
import SearchField from "@/src/components/vault/SearchField";
import TaskDialog from "@/src/components/tasks/TaskDialog";
import type { TaskRow } from "@/src/components/tasks/task-row";
import { ActionMenu, Button, buttonClass, Chip, DataList, EmptyState, Enter, ErrorState, FilterBar, PageHeader, Segmented, Skeleton, type ActionMenuItem } from "@/src/components/ui";
import { ShortLabel } from "@/src/components/ui/ShortLabel";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useHeader } from "@/src/context/HeaderContext";
import { useToast } from "@/src/context/ToastContext";
import { useCreateIntent } from "@/src/hooks/useCreateIntent";
import { useNow, useRefreshOnReturn } from "@/src/hooks/useNow";
import { resolveTaskFocus } from "@/src/lib/task-focus";
import { dueForDay, dueText, groupTasksByDue, isOverdue, searchTasks, sortCompleted, tomorrowOf } from "@/src/lib/task-list";
import { plural, vaultRequest } from "@/src/lib/vault-ui";

/** Completadas que se pintan de una vez; el resto se pide con «Ver más». */
const COMPLETED_PAGE = 50;

const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("es-MX", { day: "2-digit", month: "short" });
const byText = (field: (task: TaskRow) => string, asc: boolean) => (a: TaskRow, b: TaskRow) => (asc ? 1 : -1) * field(a).localeCompare(field(b), "es", { sensitivity: "base" });

function TasksContent() {
  useAiPageContext({ page: "tasks", label: "Lista de tareas" });
  const router = useRouter();
  const searchParams = useSearchParams();
  const filterProjectId = searchParams.get("projectId");
  const focusTaskParam = searchParams.get("task");
  const [focusTaskId, setFocusTaskId] = useState<string | null>(null);
  const focusHandled = useRef(false);

  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [activeTab, setActiveTab] = useState<"pending" | "completed">("pending");
  const [search, setSearch] = useState("");
  const [completedShown, setCompletedShown] = useState(COMPLETED_PAGE);
  /** `null`: cerrado. `{}`: tarea nueva. Con `task`: editar esa. */
  const [dialog, setDialog] = useState<{ task?: TaskRow } | null>(null);
  useCreateIntent("tarea", () => setDialog({}));

  const now = useNow();
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const { setConfig, resetState, sortField, sortOrder } = useHeader();

  useEffect(() => {
    resetState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Tareas con un cambio en camino: un segundo toque no manda otro, y una recarga no las pisa. */
  const saving = useRef(new Set<string>());
  /** Cuántos cambios se han guardado: delata una lista leída antes del último. */
  const writes = useRef(0);
  const latestRequest = useRef(0);
  const fetchTasks = useCallback(async () => {
    const request = ++latestRequest.current;
    let result;
    let seen;
    do {
      // Si algo se guardó mientras la lista venía de camino, esa lista ya es vieja: se pide otra vez.
      seen = writes.current;
      result = await vaultRequest<TaskRow[]>("cargar la lista de tareas", "/api/tasks");
      if (request !== latestRequest.current) return;
    } while (result.ok && seen !== writes.current);
    if (result.ok) {
      const rows = result.data;
      setTasks((current) => rows.map((row) => (saving.current.has(row.id) ? (current.find((task) => task.id === row.id) ?? row) : row)));
      setLoadError("");
    } else setLoadError(result.error);
    setLoading(false);
  }, []);

  useEffect(() => {
    void fetchTasks();
  }, [fetchTasks]);
  useRefreshOnReturn(() => void fetchTasks());

  // `/tasks?task=<id>`: al cargar, abre la pestaña de esa tarea (una sola vez); id desconocido o fuera del filtro de proyecto se ignora.
  useEffect(() => {
    if (loading || loadError || focusHandled.current || !focusTaskParam) return;
    focusHandled.current = true;
    const tab = resolveTaskFocus(tasks, focusTaskParam, filterProjectId);
    if (!tab) return;
    setActiveTab(tab);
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

  const replace = (id: string, change: Partial<TaskRow>) => setTasks((current) => current.map((task) => (task.id === id ? { ...task, ...change } : task)));

  /** Cambio optimista: la fila cambia al tocar; si el servidor falla, vuelve a su sitio y se avisa. */
  async function change(task: TaskRow, next: Partial<Pick<TaskRow, "isCompleted" | "dueDate">>, done: string, undo?: Partial<Pick<TaskRow, "isCompleted" | "dueDate">>) {
    if (saving.current.has(task.id)) return;
    saving.current.add(task.id);
    const before = { isCompleted: task.isCompleted, dueDate: task.dueDate, updatedAt: task.updatedAt };
    replace(task.id, { ...next, updatedAt: new Date().toISOString() });
    const result = await vaultRequest<TaskRow>("actualizar la tarea", "/api/tasks", "PATCH", { id: task.id, ...next });
    saving.current.delete(task.id);
    writes.current += 1;
    if (!result.ok) {
      replace(task.id, before);
      addToast(result.error, "error");
      if (result.status === 404) void fetchTasks();
      return;
    }
    replace(task.id, result.data);
    addToast(done, "success", undo ? { label: "Deshacer", onClick: () => void change(result.data, undo, "Cambio deshecho.") } : undefined);
  }

  const toggle = (task: TaskRow) =>
    task.isCompleted ? change(task, { isCompleted: false }, "Tarea pendiente otra vez.", { isCompleted: true }) : change(task, { isCompleted: true }, "Tarea completada.", { isCompleted: false });

  const postpone = (task: TaskRow) => change(task, { dueDate: dueForDay(task.dueDate, tomorrowOf(new Date(), zone())) }, "Tarea movida a mañana.", { dueDate: task.dueDate ?? null });

  async function remove(task: TaskRow) {
    const ok = await confirm({ title: "Eliminar tarea", description: `Se elimina «${task.title}». No se puede deshacer.`, confirmText: "Eliminar", cancelText: "Conservar", variant: "danger" });
    if (!ok) return;
    const result = await vaultRequest<unknown>("eliminar la tarea", `/api/tasks/${task.id}`, "DELETE");
    // Si otra persona ya la borró, el resultado es el que se quería.
    if (!result.ok && result.status !== 404) return addToast(result.error, "error");
    writes.current += 1;
    setTasks((current) => current.filter((row) => row.id !== task.id));
    addToast("Tarea eliminada.", "success");
  }

  function onSaved(saved: TaskRow) {
    const isNew = !dialog?.task;
    writes.current += 1;
    setTasks((current) => (current.some((task) => task.id === saved.id) ? current.map((task) => (task.id === saved.id ? { ...task, ...saved } : task)) : [saved, ...current]));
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

  const menuFor = (task: TaskRow): ActionMenuItem[] => [
    { key: "edit", label: "Editar", icon: PencilEdit01Icon, onSelect: () => setDialog({ task }) },
    ...(task.isCompleted ? [] : [{ key: "tomorrow", label: "Mover a mañana", icon: Calendar01Icon, onSelect: () => void postpone(task) }]),
    { key: "delete", label: "Eliminar", icon: Delete01Icon, tone: "danger", onSelect: () => void remove(task) },
  ];

  const renderRow = (task: TaskRow) => {
    const overdue = !!task.dueDate && !task.isCompleted && isOverdue(task.dueDate, now, zone());
    const note = splitReminderNote(task.description);
    const links = [
      task.contact && { icon: UserIcon, text: `${task.contact.firstName} ${task.contact.lastName ?? ""}`.trim(), href: `/contacts/${task.contact.id}` },
      task.deal && { icon: PipelineIcon, text: task.deal.title, href: `/pipeline/${task.deal.id}` },
      task.appointment && { icon: Calendar01Icon, text: `Cita del ${shortDate(task.appointment.startTime)}`, href: `/appointments/${task.appointment.id}` },
      task.form && { icon: BrowserIcon, text: task.form.name, href: `/forms/${task.form.id}` },
      task.company && { icon: Building04Icon, text: task.company.name, href: null },
      severalPeople && task.assignedTo && { icon: UserIcon, text: `Asignada a ${task.assignedTo.name || task.assignedTo.email}`, href: null },
    ].filter((link) => !!link);
    return (
      <>
        <button
          type="button"
          onClick={() => void toggle(task)}
          aria-label={task.isCompleted ? `Marcar «${task.title}» como pendiente` : `Completar «${task.title}»`}
          className="crm-press group/check -ml-2 flex size-11 shrink-0 items-center justify-center self-start rounded-full"
        >
          <span
            className={`flex size-6 items-center justify-center rounded-full border-2 ${
              task.isCompleted ? "border-success bg-success text-surface-elevated" : "border-text-secondary bg-surface-elevated group-hover/check:border-action-ink"
            }`}
          >
            {task.isCompleted && <HugeiconsIcon icon={Tick01Icon} size={12} aria-hidden="true" />}
          </span>
        </button>
        <div id={`task-${task.id}`} tabIndex={-1} className="min-w-0 flex-1 rounded-control outline-none focus-visible:ring-2 focus-visible:ring-focus">
          <button
            type="button"
            onClick={() => setDialog({ task })}
            className={`flex min-h-11 w-full items-center py-1 text-left font-semibold hover:underline lg:min-h-9 ${task.isCompleted ? "text-text-secondary line-through" : "text-text-primary"}`}
          >
            <span className="min-w-0 break-words">{task.title}</span>
          </button>
          {(task.project || note.fromReminders || task.dueDate) && (
            <div className="flex min-w-0 flex-wrap items-center gap-2 pb-1">
              {task.dueDate && !task.isCompleted && <Chip tone={overdue ? "late" : "neutral"}>{`${overdue ? "Vencida · " : ""}${dueText(task.dueDate, now, zone())}`}</Chip>}
              {task.project && !filterProjectId && (
                <Link href={`/projects/${task.project.id}`} className="inline-flex min-h-11 min-w-0 max-w-full items-center gap-1 text-xs font-medium text-text-secondary-strong hover:underline lg:min-h-6">
                  <HugeiconsIcon icon={FolderKanbanIcon} size={14} className="shrink-0" aria-hidden="true" />
                  <span className="truncate">{task.project.name}</span>
                </Link>
              )}
              {note.fromReminders && <span className="text-xs text-text-secondary">{note.fromReminders}</span>}
            </div>
          )}
          {note.rest && <p className="line-clamp-3 whitespace-pre-line break-words pb-1 text-sm text-text-secondary">{note.rest}</p>}
          {links.length > 0 && (
            <div className="flex min-w-0 flex-wrap items-center gap-x-4 pb-1 text-xs text-text-secondary">
              {links.map((link) => {
                const content = (
                  <>
                    <HugeiconsIcon icon={link.icon} size={14} className="shrink-0" aria-hidden="true" />
                    <span className="truncate">{link.text}</span>
                  </>
                );
                const cls = "inline-flex min-h-11 min-w-0 max-w-full items-center gap-1 lg:min-h-6";
                return link.href ? <Link key={link.text} href={link.href} className={`${cls} hover:text-text-primary hover:underline`}>{content}</Link> : <span key={link.text} className={cls}>{content}</span>;
              })}
            </div>
          )}
        </div>
        <div className="shrink-0 self-start">
          <ActionMenu portal label={`Más acciones de «${task.title}»`} items={menuFor(task)} />
        </div>
      </>
    );
  };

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
                onRetry={() => {
                  setLoading(true);
                  void fetchTasks();
                }}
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

      {dialog && <TaskDialog task={dialog.task ?? null} projectId={filterProjectId} onClose={() => setDialog(null)} onSaved={onSaved} />}
    </>
  );
}

// La sincronización con Recordatorios de Apple escribe esta frase como descripción; se muestra como etiqueta corta.
const REMINDERS_SYNC_NOTE = /^Sincronizado desde Recordatorios de Apple(?: \(lista ([^)]+)\))?\.?\s*/;
function splitReminderNote(description?: string | null): { fromReminders: string | null; rest: string } {
  const text = description ?? "";
  const m = text.match(REMINDERS_SYNC_NOTE);
  if (!m) return { fromReminders: null, rest: text };
  return { fromReminders: m[1] && m[1] !== "Recordatorios" ? `Recordatorios · ${m[1]}` : "Recordatorios", rest: text.slice(m[0].length).trim() };
}

export default function TasksPage() {
  return (
    <Suspense fallback={<div className="px-4 py-5 sm:px-6 sm:py-6"><div className="overflow-hidden rounded-surface border border-line bg-surface-elevated"><Skeleton shape="rows" count={6} label="Cargando tareas" /></div></div>}>
      <TasksContent />
    </Suspense>
  );
}
