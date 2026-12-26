"use client";

import { useEffect, useId, useState } from "react";
import FormError from "@/src/components/vault/FormError";
import { Button, DateField, Dialog } from "@/src/components/ui";
import { useConfirm } from "@/src/context/ConfirmContext";
import { input as inputCls } from "@/src/lib/crm-ui";
import { dueDay, dueForDay, todayKey, tomorrowOf } from "@/src/lib/task-list";
import { changedFields, vaultRequest } from "@/src/lib/vault-ui";
import type { CreatePrefill } from "@/src/hooks/useCreateIntent";
import type { TaskRow } from "./task-row";

type Option = { id: string; label: string };
type Options = { projectId: Option[]; companyId: Option[]; formId: Option[]; appointmentId: Option[] };
type Load = "loading" | "ready" | "error";

const NO_OPTIONS: Options = { projectId: [], companyId: [], formId: [], appointmentId: [] };
const LABEL = "text-sm font-semibold text-text-primary";
const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const when = (iso: string) => new Date(iso).toLocaleString("es-MX", { day: "2-digit", month: "short", hour: "numeric", minute: "2-digit" });
const named = (rows: { id: string; name: string }[]) => rows.map((row) => ({ id: row.id, label: row.name }));

/** `null` si falla: los demás desplegables y el formulario siguen funcionando, y se ofrece reintentar. */
async function list<T>(url: string): Promise<T[] | null> {
  const result = await vaultRequest<T[]>("cargar las opciones", url);
  return result.ok && Array.isArray(result.data) ? result.data : null;
}

/** Lo que la tarea ya tiene vinculado siempre está en la lista, aunque su desplegable no haya cargado. */
const withCurrent = (options: Option[], current: Option | null) => (current && !options.some((option) => option.id === current.id) ? [current, ...options] : options);

/** Crear una tarea o, con `task`, editarla. `onSaved` recibe la tarea tal como quedó guardada. */
export default function TaskDialog({ task = null, projectId = null, prefill, onClose, onSaved }: { task?: TaskRow | null; projectId?: string | null; /** Con qué nace la tarea nueva: su título y a qué queda vinculada. */ prefill?: CreatePrefill; onClose: () => void; onSaved: (task: TaskRow) => void }) {
  const id = useId();
  const { confirm } = useConfirm();
  const link = task ? undefined : prefill?.link;
  const [initial] = useState(() => ({
    title: task?.title ?? prefill?.title ?? "",
    description: task?.description ?? "",
    day: dueDay(task?.dueDate, zone()),
    projectId: task ? (task.project?.id ?? "") : (link?.type === "project" ? link.id : (projectId ?? "")),
    companyId: task?.company?.id ?? (link?.type === "company" ? link.id : ""),
    formId: task?.form?.id ?? "",
    appointmentId: task?.appointment?.id ?? "",
  }));
  const [form, setForm] = useState(initial);
  const [options, setOptions] = useState<Options>(NO_OPTIONS);
  const [load, setLoad] = useState<Load>("loading");
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [titleError, setTitleError] = useState("");

  useEffect(() => {
    let cancelled = false;
    // Citas de los últimos 90 días en adelante: las más antiguas no se eligen para una tarea nueva.
    const from = encodeURIComponent(new Date(Date.now() - 90 * 86_400_000).toISOString());
    void Promise.all([
      list<{ id: string; name: string }>("/api/projects"),
      list<{ id: string; name: string }>("/api/companies"),
      list<{ id: string; name: string }>("/api/forms"),
      list<{ id: string; startTime: string; guestName: string }>(`/api/appointments?from=${from}`),
    ]).then(([projects, companies, forms, appointments]) => {
      if (cancelled) return;
      setOptions({
        projectId: named(projects ?? []),
        companyId: named(companies ?? []),
        formId: named(forms ?? []),
        appointmentId: (appointments ?? []).map((row) => ({ id: row.id, label: `${when(row.startTime)} · ${row.guestName}` })),
      });
      setLoad(projects && companies && forms && appointments ? "ready" : "error");
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const set = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));

  async function close() {
    const dirty = Object.keys(changedFields(initial, form)).length > 0;
    if (dirty && !(await confirm({ title: "¿Descartar lo escrito?", description: task ? "Los cambios de esta tarea no se han guardado." : "La tarea no se ha creado.", confirmText: "Descartar", cancelText: "Seguir editando", variant: "warning" }))) return;
    onClose();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!form.title.trim()) {
      setTitleError("Escribe qué hay que hacer.");
      document.getElementById(`${id}-title`)?.focus();
      return;
    }
    setError("");
    const { day, ...rest } = changedFields(initial, form);
    // Solo viaja lo que cambió: así editar el título no toca la hora ni los vínculos.
    const body = task
      ? { id: task.id, ...rest, ...(day === undefined ? {} : { dueDate: dueForDay(task.dueDate, day) }) }
      : { title: form.title, description: form.description, dueDate: form.day || null, projectId: form.projectId || null, companyId: form.companyId || null, formId: form.formId || null, appointmentId: form.appointmentId || null, contactId: link?.type === "contact" ? link.id : null, dealId: link?.type === "deal" ? link.id : null };
    if (task && Object.keys(body).length === 1) return onClose();
    setSaving(true);
    const result = await vaultRequest<TaskRow>(task ? "guardar la tarea" : "crear la tarea", "/api/tasks", task ? "PATCH" : "POST", body);
    setSaving(false);
    if (!result.ok) return setError(result.error);
    onSaved(result.data);
  }

  const now = new Date();
  const days = [
    { label: "Hoy", day: todayKey(now, zone()) },
    { label: "Mañana", day: tomorrowOf(now, zone()) },
    { label: "Sin fecha", day: "" },
  ];

  const select = (key: keyof Options, label: string, none: string, current: Option | null) => (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={`${id}-${key}`} className={LABEL}>{label}</label>
      <select id={`${id}-${key}`} value={form[key]} onChange={(event) => set(key, event.target.value)} className={inputCls}>
        <option value="">{none}</option>
        {withCurrent(options[key], current).map((option) => (
          <option key={option.id} value={option.id}>{option.label}</option>
        ))}
        {/* El proyecto del filtro se elige solo: mientras carga su nombre, el campo no debe parecer vacío. */}
        {form[key] && form[key] !== current?.id && !options[key].some((option) => option.id === form[key]) && <option value={form[key]}>{load === "loading" ? "Cargando…" : "El del filtro"}</option>}
      </select>
    </div>
  );

  return (
    <Dialog
      title={task ? "Editar tarea" : "Nueva tarea"}
      busy={saving}
      onClose={() => void close()}
      footer={
        <>
          <Button variant="ghost" disabled={saving} onClick={() => void close()}>Cancelar</Button>
          <Button type="submit" form={`${id}-form`} loading={saving}>{task ? "Guardar cambios" : "Crear tarea"}</Button>
        </>
      }
    >
      <form id={`${id}-form`} onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-title`} className={LABEL}>Qué hay que hacer</label>
          <input
            id={`${id}-title`}
            value={form.title}
            maxLength={190}
            onChange={(event) => {
              set("title", event.target.value);
              setTitleError("");
            }}
            autoComplete="off"
            placeholder="Ej. Llamar a Juan sobre el contrato"
            aria-invalid={titleError ? true : undefined}
            aria-describedby={titleError ? `${id}-title-error` : undefined}
            className={inputCls}
          />
          {link && (link.type === "contact" || link.type === "deal") && (
            <p className="text-sm text-text-secondary">Quedará vinculada {link.type === "contact" ? "al contacto" : "al deal"} «{link.label}».</p>
          )}
          {titleError && <p id={`${id}-title-error`} role="alert" className="text-sm text-danger">{titleError}</p>}
        </div>

        <div className="flex flex-col gap-1.5">
          <span className={LABEL}>Fecha límite</span>
          <DateField value={form.day} onChange={(day) => set("day", day)} label="Fecha límite" placeholder="Sin fecha" />
          <div className="flex flex-wrap gap-2">
            {days.map((option) => (
              <Button key={option.label} size="xs" variant={form.day === option.day ? "secondary" : "outline"} aria-pressed={form.day === option.day} onClick={() => set("day", option.day)}>{option.label}</Button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-notes`} className={LABEL}>Notas (opcional)</label>
          <textarea id={`${id}-notes`} rows={3} value={form.description} onChange={(event) => set("description", event.target.value)} className={inputCls} />
        </div>

        {select("projectId", "Proyecto (opcional)", "Sin proyecto", task?.project ? { id: task.project.id, label: task.project.name } : link?.type === "project" ? link : null)}

        <details open={Boolean(initial.companyId || initial.formId || initial.appointmentId)}>
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-action-ink">Vincular con una empresa, formulario o cita</summary>
          <div className="mt-2 flex flex-col gap-4">
            {select("companyId", "Empresa", "Ninguna", task?.company ? { id: task.company.id, label: task.company.name } : link?.type === "company" ? link : null)}
            {select("formId", "Formulario", "Ninguno", task?.form ? { id: task.form.id, label: task.form.name } : null)}
            {select("appointmentId", "Cita", "Ninguna", task?.appointment ? { id: task.appointment.id, label: `${when(task.appointment.startTime)} · ${task.appointment.guestName}` } : null)}
          </div>
        </details>

        {load === "error" && (
          <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-warning-soft px-3 py-2 text-sm text-warning">
            <span>Faltan opciones para vincular: no se pudieron cargar todas.</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setLoad("loading");
                setAttempt((current) => current + 1);
              }}
            >
              Reintentar
            </Button>
          </div>
        )}

        <FormError>{error}</FormError>
      </form>
    </Dialog>
  );
}
