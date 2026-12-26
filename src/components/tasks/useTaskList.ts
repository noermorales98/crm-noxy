"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useToast } from "@/src/context/ToastContext";
import { useRefreshOnReturn } from "@/src/hooks/useNow";
import { dueForDay, tomorrowOf } from "@/src/lib/task-list";
import { vaultRequest } from "@/src/lib/vault-ui";
import type { TaskRow } from "./task-row";

type Change = Partial<Pick<TaskRow, "isCompleted" | "dueDate">>;

const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/**
 * Lista de tareas con sus acciones: la usan `/tasks` y la ficha de proyecto. Con `projectId`, solo las de ese proyecto.
 * `onChange` avisa de cada cambio ya guardado (p. ej. para poner al día los números de las pestañas).
 */
export function useTaskList({ projectId, onChange }: { projectId?: string; onChange?: () => void } = {}) {
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const url = projectId ? `/api/tasks?projectId=${encodeURIComponent(projectId)}` : "/api/tasks";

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
      result = await vaultRequest<TaskRow[]>("cargar la lista de tareas", url);
      if (request !== latestRequest.current) return;
    } while (result.ok && seen !== writes.current);
    if (result.ok) {
      const rows = result.data;
      setTasks((current) => rows.map((row) => (saving.current.has(row.id) ? (current.find((task) => task.id === row.id) ?? row) : row)));
      setLoadError("");
    } else setLoadError(result.error);
    setLoading(false);
  }, [url]);

  useEffect(() => {
    void fetchTasks();
  }, [fetchTasks]);
  useRefreshOnReturn(() => void fetchTasks());

  const retry = () => {
    setLoading(true);
    void fetchTasks();
  };

  const replace = (id: string, change: Partial<TaskRow>) => setTasks((current) => current.map((task) => (task.id === id ? { ...task, ...change } : task)));

  /** Cambio optimista: la fila cambia al tocar; si el servidor falla, vuelve a su sitio y se avisa. */
  async function change(task: TaskRow, next: Change, done: string, undo?: Change) {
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
    onChange?.();
    addToast(done, "success", undo ? { label: "Deshacer", onClick: () => void change(result.data, undo, "Cambio deshecho.") } : undefined);
  }

  const toggle = (task: TaskRow) =>
    task.isCompleted ? change(task, { isCompleted: false }, "Tarea pendiente otra vez.", { isCompleted: true }) : change(task, { isCompleted: true }, "Tarea completada.", { isCompleted: false });

  const postpone = (task: TaskRow) => change(task, { dueDate: dueForDay(task.dueDate, tomorrowOf(new Date(), zone())) }, "Tarea movida a mañana.", { dueDate: task.dueDate ?? null });

  async function remove(task: TaskRow) {
    const ok = await confirm({ title: "Eliminar tarea", description: `Se elimina «${task.title}». No se puede deshacer.${task.form && task.deal ? " La creó un formulario: esa persona también dejará de salir en los registrados del proyecto." : ""}`, confirmText: "Eliminar", cancelText: "Conservar", variant: "danger" });
    if (!ok) return;
    const result = await vaultRequest<unknown>("eliminar la tarea", `/api/tasks/${task.id}`, "DELETE");
    // Si otra persona ya la borró, el resultado es el que se quería.
    if (!result.ok && result.status !== 404) return addToast(result.error, "error");
    writes.current += 1;
    setTasks((current) => current.filter((row) => row.id !== task.id));
    onChange?.();
    addToast("Tarea eliminada.", "success");
  }

  /** Pone en la lista una tarea recién creada o editada. En la de un proyecto, la que se fue a otro sale. */
  function upsert(saved: TaskRow) {
    writes.current += 1;
    setTasks((current) => {
      if (projectId && saved.project?.id !== projectId) return current.filter((task) => task.id !== saved.id);
      return current.some((task) => task.id === saved.id) ? current.map((task) => (task.id === saved.id ? { ...task, ...saved } : task)) : [saved, ...current];
    });
    onChange?.();
  }

  return { tasks, loading, loadError, fetchTasks, retry, toggle, postpone, remove, upsert };
}
