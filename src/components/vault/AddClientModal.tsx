"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { input as inputCls } from "@/src/lib/crm-ui";
import { Button, Dialog } from "@/src/components/ui";
import { vaultRequest } from "@/src/lib/vault-ui";
import FormError from "./FormError";

export default function AddClientModal({
  onSuccess,
  onClose,
}: {
  onSuccess: (client: { id: string; name: string }) => void;
  onClose: () => void;
}) {
  const id = useId();
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy.current) return;
    if (!name.trim()) return setError("Escribe el nombre del cliente.");
    busy.current = true;
    setSaving(true);
    setError("");
    const result = await vaultRequest<{ id: string; name: string }>("crear el cliente", "/api/clients", "POST", {
      name: name.trim(),
      monthlyFee: 0,
      currency: "USD",
      startDate: new Date().toISOString().slice(0, 10),
      billingDay: 1,
      notes: notes.trim() || null,
    });
    busy.current = false;
    setSaving(false);
    if (result.ok) onSuccess(result.data);
    else setError(result.error);
  }

  return (
    <Dialog
      title="Nuevo cliente"
      onClose={onClose}
      busy={saving}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancelar</Button>
          <Button type="submit" form={`${id}-form`} loading={saving}>{saving ? "Creando…" : "Crear cliente"}</Button>
        </>
      }
    >
      <form id={`${id}-form`} onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <FormError>{error}</FormError>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-name`} className="text-sm font-medium text-text-primary">Nombre del cliente</label>
          <input id={`${id}-name`} type="text" required value={name} onChange={(event) => setName(event.target.value)} className={inputCls} placeholder="Ej. Empresa Ejemplo S.A." autoComplete="off" />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-notes`} className="text-sm font-medium text-text-primary">Notas (opcional)</label>
          <textarea id={`${id}-notes`} value={notes} onChange={(event) => setNotes(event.target.value)} className={`${inputCls} resize-y`} rows={2} aria-describedby={`${id}-hint`} />
          <p id={`${id}-hint`} className="text-xs text-text-secondary">No escribas contraseñas aquí: las notas del cliente no se guardan cifradas.</p>
        </div>
        <p className="text-sm text-text-secondary">También aparecerá en Suscripciones, con cuota 0.</p>
      </form>
    </Dialog>
  );
}
