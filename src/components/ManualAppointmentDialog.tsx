"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import GuestField, { contactName, type GuestContact } from "@/src/components/appointments/GuestField";
import FormError from "@/src/components/vault/FormError";
import { Button, DateField, Dialog, TimeField } from "@/src/components/ui";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useToast } from "@/src/context/ToastContext";
import type { CreatePrefill } from "@/src/hooks/useCreateIntent";
import { useNow } from "@/src/hooks/useNow";
import { appointmentErrors, findClashes, formRange, nextSlot, type AppointmentField, type AppointmentForm } from "@/src/lib/appointment-form";
import { input as inputCls } from "@/src/lib/crm-ui";
import { DEFAULT_BLOCK_MINUTES, utcToZonedParts } from "@/src/lib/manual-appointment";
import { changedFields, plural, vaultRequest } from "@/src/lib/vault-ui";

export type AppointmentPrefill = {
  contactId?: string | null;
  dealId?: string | null;
  clientId?: string | null;
  guestName?: string;
  guestEmail?: string;
  guestPhone?: string;
};

/** Del buscador a la ventana de cita: quién es y a qué contacto o deal queda ligada. */
export function appointmentPrefill(data?: CreatePrefill): AppointmentPrefill {
  return {
    guestName: data?.name,
    guestEmail: data?.to,
    guestPhone: data?.phone,
    contactId: data?.link?.type === "contact" ? data.link.id : undefined,
    dealId: data?.link?.type === "deal" ? data.link.id : undefined,
  };
}

export type CreatedAppointment = {
  id: string;
  status: string;
  startTime: string;
  endTime: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string | null;
  notes: string | null;
  title: string | null;
  appointmentType: { id: string; name: string; duration: number; color: string } | null;
  overlaps?: number;
};

export type EditableAppointment = {
  id: string;
  title: string | null;
  startTime: string;
  endTime: string;
  guestName: string;
  guestEmail: string;
  guestPhone: string | null;
  notes: string | null;
  appointmentType: { id: string } | null;
};

type AppointmentType = { id: string; name: string; duration: number; isActive: boolean };

type BusyRow = { id: string; status: string; startTime: string; endTime: string; guestName: string; title: string | null };

// La hora se escribe y se lee en la zona del navegador: la misma en que la lista muestra las citas.
const browserTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const clock = (iso: string) => new Date(iso).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" });

const LABEL = "text-sm font-semibold text-text-primary";
const FIELD_ORDER: AppointmentField[] = ["title", "date", "time", "duration", "name", "email"];
const DAY_MS = 86_400_000;

type DialogProps = {
  open: boolean;
  onClose: () => void;
  /** Se llama al crear o al guardar los cambios de una cita. */
  onCreated: (appointment: CreatedAppointment) => void;
  prefill?: AppointmentPrefill;
  /** Si se da, el diálogo edita o reprograma esa cita en lugar de crear una. */
  appointment?: EditableAppointment | null;
};

function initialForm(appointment: EditableAppointment | null, prefill: AppointmentPrefill): AppointmentForm {
  if (!appointment) {
    return { typeId: "", title: "", ...nextSlot(new Date(), browserTimezone()), duration: "", name: prefill.guestName ?? "", email: prefill.guestEmail ?? "", phone: prefill.guestPhone ?? "", notes: "" };
  }
  const start = new Date(appointment.startTime);
  return {
    typeId: appointment.appointmentType?.id ?? "",
    title: appointment.title ?? "",
    ...utcToZonedParts(start, browserTimezone()),
    duration: String(Math.round((new Date(appointment.endTime).getTime() - start.getTime()) / 60000)),
    // En una cita sin persona el título hacía de nombre: no se repite en el campo.
    name: appointment.guestName === appointment.title ? "" : appointment.guestName,
    email: appointment.guestEmail ?? "",
    phone: appointment.guestPhone ?? "",
    notes: appointment.notes ?? "",
  };
}

/** Cita creada a mano, sin pasar por la disponibilidad. Se puede ligar a un contacto, un lead o un cliente. */
export function ManualAppointmentDialog({ open, appointment = null, ...rest }: DialogProps) {
  // Montar al abrir deja el formulario siempre limpio, sin restos de la vez anterior.
  return open ? <AppointmentDialogBody key={appointment?.id ?? "nueva"} appointment={appointment} {...rest} /> : null;
}

function AppointmentDialogBody({ onClose, onCreated, prefill = {}, appointment }: Omit<DialogProps, "open" | "appointment"> & { appointment: EditableAppointment | null }) {
  const editing = appointment !== null;
  const id = useId();
  const now = useNow();
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const [initial] = useState(() => initialForm(appointment, prefill));
  const [form, setForm] = useState(initial);
  const [types, setTypes] = useState<AppointmentType[] | null>(null);
  const [picked, setPicked] = useState<GuestContact | null>(null);
  const [errors, setErrors] = useState<Partial<Record<AppointmentField, string>>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [busyRows, setBusyRows] = useState<BusyRow[]>([]);

  useEffect(() => {
    let cancelled = false;
    void vaultRequest<AppointmentType[]>("cargar los tipos de cita", "/api/appointment-types").then((result) => {
      if (!cancelled) setTypes(result.ok && Array.isArray(result.data) ? result.data : []);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Citas de esos días, para avisar de un empalme antes de guardar. Si no cargan, el servidor lo dice al guardar.
  useEffect(() => {
    if (!form.date) return;
    let cancelled = false;
    const day = new Date(`${form.date}T00:00:00`).getTime();
    const range = `from=${encodeURIComponent(new Date(day - DAY_MS).toISOString())}&to=${encodeURIComponent(new Date(day + 2 * DAY_MS).toISOString())}`;
    void vaultRequest<BusyRow[]>("comprobar el horario", `/api/appointments?${range}`).then((result) => {
      if (!cancelled) setBusyRows(result.ok && Array.isArray(result.data) ? result.data : []);
    });
    return () => {
      cancelled = true;
    };
  }, [form.date]);

  const set = (key: keyof AppointmentForm, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors({});
  };

  // El tipo que ya tiene la cita se ofrece aunque esté inactivo: si no, el campo diría «Sin tipo».
  const offered = types?.filter((type) => type.isActive || type.id === initial.typeId) ?? [];
  const selected = offered.find((type) => type.id === form.typeId);
  const noType = form.typeId === "";
  const range = formRange(form, selected?.duration, browserTimezone());
  const moved = !editing || form.date !== initial.date || form.time !== initial.time || form.duration !== initial.duration;
  const clashes = range && moved ? findClashes(busyRows, range, appointment?.id) : [];
  const past = Boolean(range && moved && range.start < now);

  const close = async () => {
    const dirty = Object.keys(changedFields(initial, form)).length > 0;
    if (dirty && !(await confirm({ title: "¿Descartar lo escrito?", description: editing ? "Los cambios de esta cita no se han guardado." : "La cita no se ha creado.", confirmText: "Descartar", cancelText: "Seguir editando", variant: "warning" }))) return;
    onClose();
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const found = appointmentErrors(form);
    setErrors(found);
    const first = FIELD_ORDER.find((field) => found[field]);
    if (first) {
      const box = document.getElementById(`${id}-${first}`);
      (box?.matches("input") ? box : box?.querySelector<HTMLElement>("button, input, select"))?.focus();
      return;
    }
    setSaving(true);
    setError("");
    const fields = {
      title: form.title,
      date: form.date,
      time: form.time,
      // Al editar, un campo vacío guarda la duración que sugiere, no la anterior.
      durationMinutes: form.duration ? Number(form.duration) : editing ? (selected?.duration ?? DEFAULT_BLOCK_MINUTES) : undefined,
      guestName: form.name,
      guestEmail: form.email,
      guestPhone: form.phone,
      notes: form.notes,
      timezone: browserTimezone(),
    };
    const result = editing
      ? await vaultRequest<CreatedAppointment>("guardar la cita", `/api/appointments/${appointment.id}`, "PATCH", {
          ...fields,
          // El tipo solo viaja si se cambió; null lo quita (horario apartado).
          ...(form.typeId !== initial.typeId ? { appointmentTypeId: form.typeId || null } : {}),
          ...(picked ? { contactId: picked.id } : {}),
        })
      : await vaultRequest<CreatedAppointment>("crear la cita", "/api/appointments", "POST", {
          ...fields,
          appointmentTypeId: form.typeId || undefined,
          contactId: prefill.contactId ?? picked?.id,
          dealId: prefill.dealId ?? undefined,
          clientId: prefill.clientId ?? undefined,
        });
    setSaving(false);
    if (!result.ok) return setError(result.error);
    const done = editing ? "Cita actualizada." : "Cita creada.";
    const { overlaps } = result.data;
    addToast(overlaps ? `${done} Se empalma con ${plural(overlaps, "cita", "citas")}.` : done, overlaps ? "info" : "success");
    onCreated(result.data);
    onClose();
  };

  const invalid = (field: AppointmentField) => ({ "aria-invalid": errors[field] ? true : undefined, "aria-describedby": errors[field] ? `${id}-${field}-error` : undefined });
  const problem = (field: AppointmentField): ReactNode => errors[field] && <p id={`${id}-${field}-error`} role="alert" className="text-sm text-danger">{errors[field]}</p>;

  return (
    <Dialog
      title={editing ? "Editar cita" : "Nueva cita"}
      busy={saving}
      onClose={() => void close()}
      footer={
        <>
          <Button variant="ghost" disabled={saving} onClick={() => void close()}>{editing ? "Descartar cambios" : "Cancelar"}</Button>
          <Button type="submit" form={`${id}-form`} loading={saving}>{editing ? "Guardar cambios" : "Crear cita"}</Button>
        </>
      }
    >
      <form id={`${id}-form`} onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-type`} className={LABEL}>Tipo de cita</label>
          <select id={`${id}-type`} value={form.typeId} onChange={(event) => set("typeId", event.target.value)} className={inputCls}>
            <option value="">Sin tipo: apartar horario</option>
            {/* Mientras cargan los tipos, el de esta cita no debe parecer «Sin tipo». */}
            {form.typeId && !selected && <option value={form.typeId}>{types ? "Tipo actual" : "Cargando…"}</option>}
            {offered.map((type) => (
              <option key={type.id} value={type.id}>{type.name} · {type.duration} min</option>
            ))}
          </select>
          <span className="text-xs text-text-secondary">
            {noType ? "Bloquea ese horario en todas tus agendas." : "Ocupa ese horario en las agendas que lo comparten."}
          </span>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-title`} className={LABEL}>Título{noType ? "" : " (opcional)"}</label>
          <input id={`${id}-title`} value={form.title} onChange={(event) => set("title", event.target.value)} placeholder={noType ? "Comida con proveedor, trámite, visita…" : selected?.name} autoComplete="off" className={inputCls} {...invalid("title")} />
          {problem("title")}
        </div>

        <div id={`${id}-date`} className="flex flex-col gap-1.5">
          <span className={LABEL}>Fecha</span>
          <DateField value={form.date} onChange={(date) => set("date", date)} label="Fecha de la cita" />
          {problem("date")}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-3">
          <div id={`${id}-time`} className="flex flex-col gap-1.5">
            <span className={LABEL}>Hora</span>
            <TimeField value={form.time} onChange={(time) => set("time", time)} label="Hora de la cita" />
            {problem("time")}
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-duration`} className={LABEL}>Duración (min)</label>
            <input id={`${id}-duration`} type="number" inputMode="numeric" min={5} max={1440} step={5} value={form.duration} onChange={(event) => set("duration", event.target.value)} placeholder={selected ? String(selected.duration) : "60"} className={inputCls} {...invalid("duration")} />
            {problem("duration")}
          </div>
        </div>

        {/* Avisos, no errores: la cita se puede guardar igual. */}
        <div role="status" className="flex flex-col gap-2 empty:hidden">
          {past && <p className="rounded-control bg-warning-soft px-3 py-2 text-sm text-warning">Esa hora ya pasó. Puedes guardarla para dejar constancia.</p>}
          {clashes.length > 0 && (
            <p className="rounded-control bg-warning-soft px-3 py-2 text-sm text-warning">
              Se empalma con «{clashes[0].title?.trim() || clashes[0].guestName}» ({clock(clashes[0].startTime)} a {clock(clashes[0].endTime)}){clashes.length > 1 ? ` y ${clashes.length - 1} más` : ""}.
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-name`} className={LABEL}>Con quién{noType || form.title.trim() ? " (opcional)" : ""}</label>
          <GuestField
            id={`${id}-name`}
            value={form.name}
            suggest={!prefill.contactId && !prefill.dealId && !prefill.clientId}
            error={errors.name}
            onChange={(name) => {
              set("name", name);
              if (!picked) return;
              // Ya no es ese contacto: sus datos no se quedan en la cita de otra persona.
              setForm((current) => ({ ...current, email: current.email === (picked.email ?? "") ? "" : current.email, phone: current.phone === (picked.phone ?? "") ? "" : current.phone }));
              setPicked(null);
            }}
            onPick={(contact) => {
              setPicked(contact);
              setErrors({});
              // El correo y el teléfono son los del contacto: no se mezclan con los de quien estuviera antes.
              setForm((current) => ({ ...current, name: contactName(contact), email: contact.email ?? "", phone: contact.phone ?? "" }));
            }}
          />
          {picked && <span className="text-xs text-text-secondary">Se vincula con este contacto.</span>}
          {problem("name")}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-3">
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor={`${id}-email`} className={LABEL}>Correo (opcional)</label>
            <input id={`${id}-email`} type="email" inputMode="email" autoComplete="off" autoCapitalize="none" value={form.email} onChange={(event) => set("email", event.target.value)} className={inputCls} {...invalid("email")} />
            {problem("email")}
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor={`${id}-phone`} className={LABEL}>Teléfono (opcional)</label>
            <input id={`${id}-phone`} type="tel" inputMode="tel" autoComplete="off" value={form.phone} onChange={(event) => set("phone", event.target.value)} className={inputCls} />
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-notes`} className={LABEL}>Descripción (opcional)</label>
          <textarea id={`${id}-notes`} rows={3} value={form.notes} onChange={(event) => set("notes", event.target.value)} className={inputCls} />
        </div>

        <FormError>{error}</FormError>
      </form>
    </Dialog>
  );
}
