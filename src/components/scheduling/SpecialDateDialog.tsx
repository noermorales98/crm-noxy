"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, Dialog, Segmented, Switch } from "@/src/components/ui";
import FormError from "@/src/components/vault/FormError";
import { useConfirm } from "@/src/context/ConfirmContext";
import { input } from "@/src/lib/crm-ui";
import { parseBlocked, parseExtra } from "@/src/lib/booking-hours";
import { timezoneLabel } from "@/src/lib/timezones";
import { vaultRequest } from "@/src/lib/vault-ui";
import { Field } from "./Field";

export type SpecialDraft = {
  /** Con id se edita; sin él, se crea. */
  id?: string;
  mode: "block" | "extra";
  title: string;
  from: string;
  to: string;
  allDay: boolean;
  startTime: string;
  endTime: string;
};

type Props = { draft: SpecialDraft; timezone: string; today: string; onClose: () => void; onSaved: (message: string) => void };

/** Una sola ventana para cerrar o abrir fechas fuera de lo normal. */
export function SpecialDateDialog({ draft, timezone, today, onClose, onSaved }: Props) {
  const { confirm } = useConfirm();
  const [form, setForm] = useState(draft);
  const [error, setError] = useState("");
  /** Citas que ya hay en ese rato: se avisa una vez y se deja seguir. */
  const [clash, setClash] = useState("");
  const [busy, setBusy] = useState(false);
  const block = form.mode === "block";
  /** Todo el día admite varios días. Por horas solo si ya venía así (la marca cambió de zona después de guardarlo). */
  const range = block && (form.allDay || (!draft.allDay && draft.to !== draft.from));

  const set = (patch: Partial<SpecialDraft>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    setError("");
    setClash("");
  };

  const close = async () => {
    if (busy) return;
    if (JSON.stringify(form) !== JSON.stringify(draft)) {
      const ok = await confirm({ title: "¿Descartar los cambios?", description: "Esta fecha no se guardará.", confirmText: "Descartar", cancelText: "Seguir editando", variant: "warning" });
      if (!ok) return;
    }
    onClose();
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const hours = { startTime: form.startTime, endTime: form.endTime };
    const body = block
      ? { title: form.title, from: form.from, to: range ? form.to || form.from : form.from, allDay: form.allDay, ...hours, confirmed: Boolean(clash) }
      : { title: form.title, date: form.from, ...hours };
    const parsed = block ? parseBlocked(body, timezone, today) : parseExtra(body, today);
    if (!parsed.ok) return setError(parsed.error);
    setBusy(true);
    const path = `/api/availability/${block ? "blocked" : "extended"}${form.id ? `/${form.id}` : ""}`;
    const result = await vaultRequest("guardar la fecha", path, form.id ? "PUT" : "POST", body);
    setBusy(false);
    if (result.ok) return onSaved(form.id ? "Cambios guardados" : block ? "Fecha bloqueada" : "Día extra abierto");
    if (result.status === 409) setClash(result.error);
    else setError(result.error);
  };

  const timeFields = (
    <>
      <Field label="De">
        <input type="time" value={form.startTime} onChange={(event) => set({ startTime: event.target.value })} className={input} />
      </Field>
      <Field label="A">
        <input type="time" value={form.endTime} onChange={(event) => set({ endTime: event.target.value })} className={input} />
      </Field>
    </>
  );

  return (
    <Dialog
      title={form.id ? (block ? "Editar bloqueo" : "Editar día extra") : "Fecha especial"}
      onClose={close}
      busy={busy}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={close} disabled={busy}>Cancelar</Button>
          <Button type="submit" form="special-form" disabled={busy}>
            {busy ? "Guardando…" : clash ? "Bloquear de todos modos" : form.id ? "Guardar cambios" : block ? "Bloquear" : "Abrir ese día"}
          </Button>
        </>
      }
    >
      <form id="special-form" noValidate onSubmit={submit} className="flex flex-col gap-4">
        {!form.id && (
          <Segmented
            label="Qué quieres hacer"
            value={form.mode}
            onChange={(mode) => set({ mode: mode as SpecialDraft["mode"] })}
            options={[{ value: "block", label: "No atender" }, { value: "extra", label: "Abrir horas extra" }]}
          />
        )}
        <div className="grid grid-cols-2 items-start gap-3">
          <Field label={range ? "Desde" : "Día"} className={range ? undefined : "col-span-2"}>
            {/* Si el último día queda antes del primero, lo acompaña. */}
            <input type="date" min={form.id && draft.from < today ? undefined : today} value={form.from} onChange={(event) => set({ from: event.target.value, ...(form.to < event.target.value ? { to: event.target.value } : {}) })} className={input} />
          </Field>
          {range && (
            <Field label="Hasta">
              <input type="date" min={form.from || today} value={form.to} onChange={(event) => set({ to: event.target.value })} className={input} />
            </Field>
          )}
          {block && (
            <div className="col-span-2 flex min-h-11 items-center justify-between gap-3 text-sm font-medium text-text-primary">
              <span aria-hidden="true">Todo el día</span>
              <Switch label="Todo el día" checked={form.allDay} onChange={(allDay) => set({ allDay })} />
            </div>
          )}
          {(!block || !form.allDay) && timeFields}
        </div>
        <Field label="Motivo (opcional)" hint="Solo lo ves tú.">
          <input value={form.title} maxLength={120} onChange={(event) => set({ title: event.target.value })} className={input} placeholder={block ? "Vacaciones" : "Sábado especial"} autoComplete="off" />
        </Field>
        <p className="text-xs text-text-secondary">
          Se aplica a todos tus horarios. {block ? `Hora de ${timezoneLabel(timezone)}.` : "Las horas se leen en la zona de cada horario."}
        </p>
        {clash && (
          <p role="alert" className="rounded-control bg-warning-soft px-3 py-2.5 text-sm text-warning">
            {clash} <Link href="/appointments" className="font-semibold underline">Ver citas</Link>
          </p>
        )}
        <FormError>{error}</FormError>
      </form>
    </Dialog>
  );
}
