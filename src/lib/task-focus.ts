export type FocusTab = "pending" | "completed";

/** Decide a qué pestaña ir para enseñar la tarea de `?task=`; null si no existe o el filtro de proyecto la oculta. */
export function resolveTaskFocus(
  tasks: { id: string; isCompleted: boolean; project?: { id: string } | null }[],
  taskId: string | null,
  projectFilterId: string | null = null,
): FocusTab | null {
  if (!taskId) return null;
  const t = tasks.find((x) => x.id === taskId);
  if (!t) return null;
  if (projectFilterId && t.project?.id !== projectFilterId) return null;
  return t.isCompleted ? "completed" : "pending";
}
