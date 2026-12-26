"use client";

import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import { BrowserIcon, Building04Icon, Calendar01Icon, Delete01Icon, FolderKanbanIcon, PencilEdit01Icon, PipelineIcon, Tick01Icon, UserIcon } from "@hugeicons/core-free-icons";
import { ActionMenu, Chip, type ActionMenuItem } from "@/src/components/ui";
import { dueText, isOverdue } from "@/src/lib/task-list";
import type { TaskRow } from "./task-row";

const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("es-MX", { day: "2-digit", month: "short" });

// La sincronización con Recordatorios de Apple escribe esta frase como descripción; se muestra como etiqueta corta.
const REMINDERS_SYNC_NOTE = /^Sincronizado desde Recordatorios de Apple(?: \(lista ([^)]+)\))?\.?\s*/;
function splitReminderNote(description?: string | null): { fromReminders: string | null; rest: string } {
  const text = description ?? "";
  const m = text.match(REMINDERS_SYNC_NOTE);
  if (!m) return { fromReminders: null, rest: text };
  return { fromReminders: m[1] && m[1] !== "Recordatorios" ? `Recordatorios · ${m[1]}` : "Recordatorios", rest: text.slice(m[0].length).trim() };
}

type TaskItemProps = {
  task: TaskRow;
  now: Date;
  /** La lista ya es de un proyecto: no se repite en cada fila. */
  hideProject?: boolean;
  /** Solo título y fecha, sin notas ni vínculos: para resúmenes. */
  compact?: boolean;
  /** Con varias personas en la lista, a quién está asignada. */
  showAssignee?: boolean;
  onToggle: (task: TaskRow) => unknown;
  onEdit: (task: TaskRow) => void;
  onPostpone: (task: TaskRow) => unknown;
  onRemove: (task: TaskRow) => unknown;
};

/** Contenido de una fila de tarea (dentro de `DataList`): completar, abrir, vínculos y menú. */
export default function TaskItem({ task, now, hideProject = false, compact = false, showAssignee = false, onToggle, onEdit, onPostpone, onRemove }: TaskItemProps) {
  const menu: ActionMenuItem[] = [
    { key: "edit", label: "Editar", icon: PencilEdit01Icon, onSelect: () => onEdit(task) },
    ...(task.isCompleted ? [] : [{ key: "tomorrow", label: "Mover a mañana", icon: Calendar01Icon, onSelect: () => void onPostpone(task) }]),
    { key: "delete", label: "Eliminar", icon: Delete01Icon, tone: "danger", onSelect: () => void onRemove(task) },
  ];
  const overdue = !!task.dueDate && !task.isCompleted && isOverdue(task.dueDate, now, zone());
  const note = splitReminderNote(task.description);
  const links = [
    task.contact && { icon: UserIcon, text: `${task.contact.firstName} ${task.contact.lastName ?? ""}`.trim(), href: `/contacts/${task.contact.id}` },
    task.deal && { icon: PipelineIcon, text: task.deal.title, href: `/pipeline/${task.deal.id}` },
    task.appointment && { icon: Calendar01Icon, text: `Cita del ${shortDate(task.appointment.startTime)}`, href: `/appointments/${task.appointment.id}` },
    task.form && { icon: BrowserIcon, text: task.form.name, href: `/forms/${task.form.id}` },
    task.company && { icon: Building04Icon, text: task.company.name, href: null },
    showAssignee && task.assignedTo && { icon: UserIcon, text: `Asignada a ${task.assignedTo.name || task.assignedTo.email}`, href: null },
  ].filter((link) => !!link);
  return (
    <>
      <button
        type="button"
        onClick={() => void onToggle(task)}
        aria-label={task.isCompleted ? `Marcar «${task.title}» como pendiente` : `Completar «${task.title}»`}
        className="crm-press group/check -ml-2 flex size-11 lg:size-10 shrink-0 items-center justify-center self-start rounded-full"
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
          onClick={() => onEdit(task)}
          className={`flex min-h-11 w-full items-center py-1 text-left font-semibold hover:underline lg:min-h-10 ${task.isCompleted ? "text-text-secondary line-through" : "text-text-primary"}`}
        >
          <span className="min-w-0 break-words">{task.title}</span>
        </button>
        {((task.project && !hideProject) || note.fromReminders || (task.dueDate && !task.isCompleted)) && (
          <div className="flex min-w-0 flex-wrap items-center gap-2 pb-1">
            {task.dueDate && !task.isCompleted && <Chip tone={overdue ? "late" : "neutral"}>{`${overdue ? "Vencida · " : ""}${dueText(task.dueDate, now, zone())}`}</Chip>}
            {task.project && !hideProject && (
              <Link href={`/projects/${task.project.id}`} className="inline-flex min-h-11 min-w-0 max-w-full items-center gap-1 text-xs font-medium text-text-secondary-strong hover:underline lg:min-h-6">
                <HugeiconsIcon icon={FolderKanbanIcon} size={14} className="shrink-0" aria-hidden="true" />
                <span className="truncate">{task.project.name}</span>
              </Link>
            )}
            {note.fromReminders && <span className="text-xs text-text-secondary">{note.fromReminders}</span>}
          </div>
        )}
        {note.rest && !compact && <p className="line-clamp-3 whitespace-pre-line break-words pb-1 text-sm text-text-secondary">{note.rest}</p>}
        {links.length > 0 && !compact && (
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
        <ActionMenu portal label={`Más acciones de «${task.title}»`} items={menu} />
      </div>
    </>
  );
}
