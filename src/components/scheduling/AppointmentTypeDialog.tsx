"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Button, Dialog, cn } from "@/src/components/ui";
import FormError from "@/src/components/vault/FormError";
import { useConfirm } from "@/src/context/ConfirmContext";
import { input } from "@/src/lib/crm-ui";
import { DURATIONS, parseAppointmentType, slugify, type TypeField } from "@/src/lib/appointment-type-input";
import { timezoneLabel } from "@/src/lib/timezones";
import { changedFields, vaultRequest } from "@/src/lib/vault-ui";
import { weekSummary } from "@/src/lib/week-summary";
import { Field } from "./Field";
import type { AppointmentTypeRow, MailCompany, Schedule } from "./types";

type Form = { name: string; description: string; duration: string; color: string; location: string; slug: string; scheduleId: string; companyId: string; bufferAfter: string; maxAdvanceDays: string };

/** Campos que viven en «Más opciones»: si uno falla, se abre. */
const FOLDED: TypeField[] = ["slug", "bufferAfter", "maxAdvanceDays"];

type Props = {
  /** El que se edita, o el que sirve de copia si `duplicate`. */
  type: AppointmentTypeRow | null;
  duplicate?: boolean;
  schedules: Schedule[];
  companies: MailCompany[];
  onClose: () => void;
  onSaved: (saved: { slug: string; created: boolean }) => void;
};

export function AppointmentTypeDialog({ type, duplicate = false, schedules, companies, onClose, onSaved }: Props) {
  const { confirm } = useConfirm();
  const editing = type && !duplicate ? type : null;
  const [initial] = useState<Form>(() => ({
    name: type ? `${type.name}${duplicate ? " (copia)" : ""}` : "",
    description: type?.description ?? "",
    duration: String(type?.duration ?? 30),
    color: type?.color ?? "#3545D6",
    location: type?.location ?? "",
    slug: editing ? editing.slug : type ? slugify(`${type.name} copia`) : "",
    scheduleId: type?.scheduleId ?? schedules[0]?.id ?? "",
    companyId: type?.companyId ?? "",
    bufferAfter: String(type?.bufferAfter ?? 0),
    maxAdvanceDays: String(type?.maxAdvanceDays ?? 30),
  }));
  const [form, setForm] = useState(initial);
  /** La dirección sigue al nombre hasta que alguien la escribe a mano. */
  const [ownSlug, setOwnSlug] = useState(Boolean(editing));
  const [more, setMore] = useState(false);
  const [wrong, setWrong] = useState<{ field?: TypeField; error: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const set = (patch: Partial<Form>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    setWrong(null);
  };
  const errorOf = (field: TypeField) => (wrong?.field === field ? wrong.error : undefined);
  const schedule = schedules.find((item) => item.id === form.scheduleId);
  const company = companies.find((item) => item.id === form.companyId);
  const durations = DURATIONS.includes(Number(form.duration)) ? DURATIONS : [...DURATIONS, Number(form.duration)].sort((a, b) => a - b);

  const close = async () => {
    if (busy) return;
    if (Object.keys(changedFields(initial, form)).length > 0) {
      const ok = await confirm({ title: "¿Descartar los cambios?", description: "Lo que escribiste en este tipo de cita se perderá.", confirmText: "Descartar", cancelText: "Seguir editando", variant: "warning" });
      if (!ok) return;
    }
    onClose();
  };

  const fail = (field: TypeField | undefined, error: string) => {
    setWrong({ field, error });
    if (field && FOLDED.includes(field)) setMore(true);
    // Tras pintar: el campo puede estar dentro de lo plegado.
    if (field) requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>(`[name="${field}"]`)?.focus());
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const body = editing ? changedFields(initial, form) : form;
    if (editing && Object.keys(body).length === 0) return onClose();
    const parsed = parseAppointmentType(body, Boolean(editing));
    if (!parsed.ok) return fail(parsed.field, parsed.error);
    setBusy(true);
    const result = await vaultRequest<unknown>("guardar el tipo de cita", editing ? `/api/appointment-types/${editing.id}` : "/api/appointment-types", editing ? "PUT" : "POST", body);
    setBusy(false);
    if (!result.ok) return fail((result.data as { field?: TypeField } | null)?.field, result.error);
    onSaved({ slug: form.slug, created: !editing });
  };

  return (
    <Dialog
      wide
      title={editing ? "Editar tipo de cita" : duplicate ? "Duplicar tipo de cita" : "Nuevo tipo de cita"}
      onClose={close}
      busy={busy}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={close} disabled={busy}>Cancelar</Button>
          <Button type="submit" form="type-form" disabled={busy}>{busy ? "Guardando…" : editing ? "Guardar cambios" : "Crear tipo"}</Button>
        </>
      }
    >
      <form ref={formRef} id="type-form" noValidate onSubmit={submit} className="flex flex-col gap-4">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <Field label="Nombre" error={errorOf("name")} hint={form.slug && !editing ? `Enlace: /schedule/${form.slug}` : undefined}>
            <input
              name="name"
              value={form.name}
              onChange={(event) => set({ name: event.target.value, ...(ownSlug ? {} : { slug: slugify(event.target.value) }) })}
              className={input}
              placeholder="Consulta inicial"
              autoComplete="off"
            />
          </Field>
          <Field label="Color">
            <input type="color" value={form.color} onChange={(event) => set({ color: event.target.value })} className="h-11 lg:h-10 w-14 cursor-pointer rounded-control border border-line bg-surface-elevated p-1" />
          </Field>
        </div>

        <fieldset className="min-w-0">
          <legend className="mb-1 text-sm font-medium text-text-primary">Duración en minutos</legend>
          <div className="grid auto-cols-fr grid-flow-col gap-1">
            {durations.map((minutes) => {
              const checked = String(minutes) === form.duration;
              return (
                <label
                  key={minutes}
                  data-check-ignore-tap
                  className={cn(
                    "flex min-h-11 cursor-pointer items-center justify-center rounded-control border text-sm tabular-nums transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-action-ink lg:min-h-10",
                    checked ? "border-action-ink bg-nav-active font-semibold text-text-primary" : "border-line text-text-secondary-strong hover:bg-nav-hover",
                  )}
                >
                  <input type="radio" name="duration" value={minutes} checked={checked} onChange={() => set({ duration: String(minutes) })} className="sr-only min-h-0! min-w-0!" />
                  {minutes}
                </label>
              );
            })}
          </div>
          {errorOf("duration") && <p className="mt-1 text-xs text-danger">{errorOf("duration")}</p>}
        </fieldset>

        <Field
          label="Horario"
          error={errorOf("scheduleId")}
          hint={schedule ? `${weekSummary(schedule.slots)} · ${timezoneLabel(schedule.timezone)}` : undefined}
        >
          <select name="scheduleId" value={form.scheduleId} onChange={(event) => set({ scheduleId: event.target.value })} className={input}>
            {!schedule && <option value="">Elige un horario</option>}
            {schedules.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </Field>

        <Field label="Dónde será (opcional)">
          <input value={form.location} onChange={(event) => set({ location: event.target.value })} maxLength={190} className={input} placeholder="Enlace de la videollamada o dirección" autoComplete="off" />
        </Field>

        <details open={more} onToggle={(event) => setMore(event.currentTarget.open)} className="group border-t border-line pt-1">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-action-ink [&::-webkit-details-marker]:hidden">
            <span className="shrink-0">{more ? "Menos opciones" : "Más opciones"}</span>
            {!more && <span className="min-w-0 truncate text-xs font-normal text-text-secondary">Descripción, enlace, descanso, antelación y correo</span>}
          </summary>
          <div className="flex flex-col gap-4 pt-2">
            <div className="grid items-start gap-4 sm:grid-cols-2 sm:gap-3">
              <Field label="Descripción" hint="La lee quien reserva.">
                <textarea rows={1} value={form.description} onChange={(event) => set({ description: event.target.value })} className={`${input} min-h-11 resize-y`} />
              </Field>
              <Field
                label="Dirección del enlace"
                error={errorOf("slug")}
                hint={editing && form.slug !== initial.slug ? "Los enlaces que ya enviaste dejarán de abrir." : `/schedule/${form.slug || "consulta-inicial"}`}
              >
                <input
                  name="slug"
                  value={form.slug}
                  onChange={(event) => {
                    setOwnSlug(true);
                    set({ slug: event.target.value.toLowerCase().replace(/\s+/g, "-") });
                  }}
                  className={input}
                  autoCapitalize="none"
                  autoComplete="off"
                  spellCheck={false}
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 items-start gap-3">
              <Field label="Descanso después" error={errorOf("bufferAfter")} hint="Minutos libres entre citas.">
                <input name="bufferAfter" type="number" inputMode="numeric" min={0} max={480} value={form.bufferAfter} onChange={(event) => set({ bufferAfter: event.target.value })} className={input} />
              </Field>
              <Field label="Reservar hasta" error={errorOf("maxAdvanceDays")} hint="Días por adelantado.">
                <input name="maxAdvanceDays" type="number" inputMode="numeric" min={1} max={365} value={form.maxAdvanceDays} onChange={(event) => set({ maxAdvanceDays: event.target.value })} className={input} />
              </Field>
            </div>
            <Field
              label="Empresa que envía la confirmación"
              hint={company && !company.smtpHost ? "Esta empresa no tiene correo de envío. Saldrá desde otra que sí lo tenga." : !company ? "Saldrá desde la primera empresa con correo de envío." : undefined}
            >
              <select value={form.companyId} onChange={(event) => set({ companyId: event.target.value })} className={input}>
                <option value="">Sin elegir</option>
                {form.companyId && !company && <option value={form.companyId}>{type?.company?.name ?? "La actual"}</option>}
                {companies.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </Field>
          </div>
        </details>

        {schedules.length === 0 && (
          <p className="text-sm text-text-secondary">
            Antes necesitas un horario. <Link href="/availability" className="font-semibold text-action-ink hover:underline">Crear horario</Link>
          </p>
        )}
        <FormError>{wrong && !wrong.field ? wrong.error : ""}</FormError>
      </form>
    </Dialog>
  );
}
