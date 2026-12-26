// Lista de Tareas: grupos por urgencia, orden, búsqueda y cambio de día. Funciones puras: la pantalla solo las dibuja.
import { addDays } from "../components/ui/date-time-math.ts";
import { dayLabel } from "./appointment-groups.ts";
import { isDateOnly, taskDayKey, taskDueChip } from "./task-due.ts";
import { matchesText } from "./vault-ui.ts";

type Due = { dueDate?: string | null };

const todayKey = (now: Date, timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
const dueTime = (task: Due) => (task.dueDate ? new Date(task.dueDate).getTime() : Number.POSITIVE_INFINITY);

export type TaskGroup<T> = { key: "overdue" | "today" | "week" | "later" | "none"; label: string; items: T[] };

const GROUPS: { key: TaskGroup<never>["key"]; label: string }[] = [
  { key: "overdue", label: "Vencidas" },
  { key: "today", label: "Hoy" },
  { key: "week", label: "Próximos 7 días" },
  { key: "later", label: "Más adelante" },
  { key: "none", label: "Sin fecha" },
];

/** ¿Venció? Una tarea con solo fecha vence al día siguiente, no a medianoche UTC del mismo día. */
export const isOverdue = (dueDate: string | Date, now: Date, timeZone: string) => taskDueChip(new Date(dueDate), now, timeZone).overdue;

/** Vencidas, hoy, 7 días, después y sin fecha; dentro de cada grupo, lo más cercano arriba. Los grupos vacíos no salen. */
export function groupTasksByDue<T extends Due>(tasks: T[], now: Date, timeZone: string): TaskGroup<T>[] {
  const today = todayKey(now, timeZone);
  const week = addDays(today, 7);
  const keyOf = (task: T): TaskGroup<T>["key"] => {
    if (!task.dueDate) return "none";
    if (isOverdue(task.dueDate, now, timeZone)) return "overdue";
    const day = taskDayKey(new Date(task.dueDate), timeZone);
    return day <= today ? "today" : day <= week ? "week" : "later";
  };
  const sorted = [...tasks].sort((a, b) => (dueTime(a) === dueTime(b) ? 0 : dueTime(a) - dueTime(b)));
  return GROUPS.map((group) => ({ ...group, items: sorted.filter((task) => keyOf(task) === group.key) })).filter((group) => group.items.length > 0);
}

/** «Hoy», «Mañana», «vie, 20 nov»; con hora si la tarea la tiene. */
export function dueText(dueDate: string, now: Date, timeZone: string): string {
  const due = new Date(dueDate);
  const day = dayLabel(taskDayKey(due, timeZone), todayKey(now, timeZone));
  return isDateOnly(due) ? day : `${day}, ${due.toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit", timeZone })}`;
}

/** Fecha «YYYY-MM-DD» de la tarea para el campo del formulario; vacía si no tiene. */
export const dueDay = (dueDate: string | null | undefined, timeZone: string) => (dueDate ? taskDayKey(new Date(dueDate), timeZone) : "");

/** Valor que se guarda al poner la tarea en `day`: si tenía hora (p. ej. venía de Recordatorios), la conserva. */
export function dueForDay(original: string | null | undefined, day: string): string | null {
  if (!day) return null;
  if (!original || isDateOnly(new Date(original))) return day;
  const [year, month, date] = day.split("-").map(Number);
  const moved = new Date(original);
  moved.setFullYear(year, month - 1, date);
  return moved.toISOString();
}

export const tomorrowOf = (now: Date, timeZone: string) => addDays(todayKey(now, timeZone), 1);
export { todayKey };

type Searchable = {
  title: string;
  description?: string | null;
  project?: { name: string } | null;
  company?: { name: string } | null;
  deal?: { title: string } | null;
  contact?: { firstName: string; lastName?: string | null } | null;
};

export function searchTasks<T extends Searchable>(tasks: T[], query: string): T[] {
  return tasks.filter((task) =>
    matchesText(query, task.title, task.description, task.project?.name, task.company?.name, task.deal?.title, task.contact ? `${task.contact.firstName} ${task.contact.lastName ?? ""}` : null),
  );
}

/** Completadas: la última que se tocó primero. */
export const sortCompleted = <T extends { updatedAt?: string }>(tasks: T[]) => [...tasks].sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
