"use client";

import { useId, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Alert01Icon,
  Calendar01Icon,
  Call02Icon,
  CheckmarkCircle01Icon,
  Delete01Icon,
  FireIcon,
  Flag01Icon,
  FolderIcon,
  Idea01Icon,
  Mail01Icon,
  Note01Icon,
  PencilEdit01Icon,
  StarIcon,
  Target01Icon,
  Task01Icon,
} from "@hugeicons/core-free-icons";
import FormError from "@/src/components/vault/FormError";
import { ActionMenu, Button, Chip, DataList, DateField, EmptyState, ErrorState, LocalDate, Skeleton } from "@/src/components/ui";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useToast } from "@/src/context/ToastContext";
import { useLoad } from "@/src/hooks/useLoad";
import { input as inputCls } from "@/src/lib/crm-ui";
import { eventDay, projectSection, type ProjectActivityRow } from "@/src/lib/project-ui";
import { vaultRequest } from "@/src/lib/vault-ui";

/** Tipos de nota (`icon` guardado), con el nombre que ve la persona. */
const NOTE_KINDS = [
  { key: "note", label: "Nota", icon: Note01Icon },
  { key: "call", label: "Llamada", icon: Call02Icon },
  { key: "mail", label: "Correo", icon: Mail01Icon },
  { key: "calendar", label: "Reunión", icon: Calendar01Icon },
  { key: "flag", label: "Hito", icon: Flag01Icon },
  { key: "idea", label: "Idea", icon: Idea01Icon },
  { key: "target", label: "Objetivo", icon: Target01Icon },
  { key: "alert", label: "Aviso", icon: Alert01Icon },
  { key: "fire", label: "Urgente", icon: FireIcon },
  { key: "star", label: "Destacado", icon: StarIcon },
];
const EVENT_ICONS = { NOTE: Note01Icon, PROJECT_CREATED: FolderIcon, TASK_CREATED: Task01Icon, TASK_COMPLETED: CheckmarkCircle01Icon, ASSOCIATIONS_UPDATED: PencilEdit01Icon };
const LABEL = "text-sm font-semibold text-text-primary";
const PANEL = "rounded-surface border border-line bg-surface-elevated";
const PAGE = 30;

export default function ProjectActivityView({ projectId }: { projectId: string }) {
  const id = useId();
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const url = `/api/projects/${projectId}/activity`;
  const { data: activity, error: loadError, loading, retry, reload, setData } = useLoad<ProjectActivityRow[]>("cargar el historial", url);
  const [note, setNote] = useState("");
  const [tags, setTags] = useState("");
  const [kind, setKind] = useState("note");
  const [eventDate, setEventDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [shown, setShown] = useState(PAGE);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!note.trim()) {
      setError("Escribe la nota.");
      document.getElementById(`${id}-note`)?.focus();
      return;
    }
    setError("");
    setSaving(true);
    const result = await vaultRequest<ProjectActivityRow>("guardar la nota", url, "POST", {
      content: note,
      tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean),
      icon: kind,
      eventDate: eventDate || null,
    });
    setSaving(false);
    if (!result.ok) return setError(result.error);
    setNote("");
    setTags("");
    setKind("note");
    setEventDate("");
    addToast("Nota guardada.", "success");
    if (activity) setData((rows) => [result.data, ...rows]);
    else void reload();
  }

  async function remove(row: ProjectActivityRow) {
    const ok = await confirm({ title: "Borrar nota", description: "La nota se borra del historial del proyecto. No se puede deshacer.", confirmText: "Borrar nota", cancelText: "Conservar", variant: "danger" });
    if (!ok) return;
    const result = await vaultRequest("borrar la nota", `${url}/${row.id}`, "DELETE");
    if (!result.ok && result.status !== 404) return addToast(result.error, "error");
    setData((rows) => rows.filter((item) => item.id !== row.id));
    addToast("Nota borrada.", "success");
  }

  const rows = activity ?? [];
  const hidden = Math.max(0, rows.length - shown);

  return (
    <div className={projectSection}>
      <form onSubmit={submit} noValidate className={`${PANEL} flex flex-col gap-3 p-3.5 sm:p-5`}>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-note`} className={LABEL}>Nueva nota</label>
          <textarea
            id={`${id}-note`}
            rows={2}
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              setError("");
            }}
            placeholder="Qué pasó, qué se acordó o qué hay que recordar"
            className={`${inputCls} resize-y`}
          />
        </div>
        <FormError>{error}</FormError>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <details className="min-w-0 flex-1">
            <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-action-ink hover:underline lg:min-h-10">Más opciones: tipo, fecha y etiquetas</summary>
            <div className="mt-2 grid gap-3 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`${id}-kind`} className={LABEL}>Tipo</label>
                <select id={`${id}-kind`} value={kind} onChange={(event) => setKind(event.target.value)} className={inputCls}>
                  {NOTE_KINDS.map((option) => (
                    <option key={option.key} value={option.key}>{option.label}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <span className={LABEL}>Cuándo ocurrió</span>
                <DateField label="Cuándo ocurrió" value={eventDate} onChange={setEventDate} placeholder="Sin fecha" />
                {eventDate && <Button variant="link" size="sm" className="self-start" onClick={() => setEventDate("")}>Quitar fecha</Button>}
              </div>
              <div className="flex flex-col gap-1.5">
                <label htmlFor={`${id}-tags`} className={LABEL}>Etiquetas</label>
                <input id={`${id}-tags`} value={tags} onChange={(event) => setTags(event.target.value)} placeholder="Separadas por comas" autoComplete="off" className={inputCls} />
              </div>
            </div>
          </details>
          <Button type="submit" loading={saving}>Guardar nota</Button>
        </div>
      </form>

      <section aria-label="Historial" className={PANEL}>
        {loading ? (
          <Skeleton shape="rows" count={5} label="Cargando historial" />
        ) : !activity ? (
          <ErrorState title={loadError} onRetry={retry} />
        ) : (
          <DataList
            label="Historial"
            rows={rows.slice(0, shown)}
            getKey={(row) => row.id}
            empty={<EmptyState title="Sin historial todavía" body="Tus notas, las tareas y los cambios de vínculos quedarán aquí, del más nuevo al más antiguo." />}
            renderRow={(row) => {
              const noteKind = row.type === "NOTE" ? NOTE_KINDS.find((option) => option.key === row.icon) : undefined;
              return (
                <>
                  <span className="flex size-8 shrink-0 items-center justify-center self-start rounded-full bg-nav-active text-[var(--nav-active-ink)]">
                    <HugeiconsIcon icon={noteKind?.icon ?? EVENT_ICONS[row.type] ?? Note01Icon} size={16} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1 py-1 text-sm">
                    <p className="whitespace-pre-line break-words text-text-primary">{row.description}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-text-secondary">
                      {noteKind && noteKind.key !== "note" && <Chip>{noteKind.label}</Chip>}
                      {row.eventDate && <Chip>{`Ocurrió el ${eventDay(row.eventDate)}`}</Chip>}
                      {row.tags?.map((tag, index) => <Chip key={`${tag}-${index}`}>{tag}</Chip>)}
                      <span>
                        {row.eventDate && "Escrita el "}
                        <LocalDate iso={row.createdAt} withTime />
                        {row.createdBy?.name && ` · ${row.createdBy.name}`}
                      </span>
                    </div>
                  </div>
                  {row.type === "NOTE" && (
                    <div className="shrink-0 self-start">
                      <ActionMenu portal label={`Más acciones de la nota «${row.description.slice(0, 40)}»`} items={[{ key: "delete", label: "Borrar nota", icon: Delete01Icon, tone: "danger", onSelect: () => void remove(row) }]} />
                    </div>
                  )}
                </>
              );
            }}
          />
        )}
      </section>
      {hidden > 0 && (
        <Button variant="secondary" className="self-center" onClick={() => setShown((count) => count + PAGE)}>Ver más ({hidden})</Button>
      )}
    </div>
  );
}
