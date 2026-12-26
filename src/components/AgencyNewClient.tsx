"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon } from "@hugeicons/core-free-icons";
import { Button, Dialog } from "@/src/components/ui";
import { ShortLabel } from "@/src/components/ui/ShortLabel";
import { useToast } from "@/src/context/ToastContext";
import { input as inputCls } from "@/src/lib/crm-ui";
import { vaultRequest } from "@/src/lib/vault-ui";

/**
 * Alta de una marca (sub-cuenta) desde el panel: te hace OWNER, la deja con su pipeline y plantillas, y refresca la lista.
 */
export default function AgencyNewClient() {
  const router = useRouter();
  const id = useId();
  const { addToast } = useToast();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const [error, setError] = useState("");

  const close = () => {
    setOpen(false);
    setError("");
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const clean = name.trim();
    if (!clean) return setError("Escribe el nombre de la marca.");
    setSaving(true);
    setError("");
    const result = await vaultRequest<unknown>("crear la marca", "/api/organizations", "POST", { name: clean });
    setSaving(false);
    if (!result.ok) return setError(result.error);
    setName("");
    setOpen(false);
    addToast(`Marca «${clean}» creada.`, "success");
    startRefresh(() => router.refresh());
  };

  return (
    <>
      <Button onClick={() => setOpen(true)} loading={refreshing}>
        <HugeiconsIcon icon={Add01Icon} size={16} aria-hidden="true" />
        <ShortLabel verb="Nueva" noun="marca" />
      </Button>
      {open && (
        <Dialog
          title="Nueva marca"
          busy={saving}
          onClose={close}
          footer={
            <>
              <Button variant="ghost" disabled={saving} onClick={close}>Cancelar</Button>
              <Button type="submit" form={`${id}-form`} loading={saving}>Crear marca</Button>
            </>
          }
        >
          <form id={`${id}-form`} onSubmit={submit} noValidate className="flex flex-col gap-4">
            <p className="text-sm text-text-secondary">Una sub-cuenta con su propio pipeline, contactos y formularios. Tendrás acceso total a ella.</p>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={`${id}-name`} className="text-sm font-semibold text-text-primary">Nombre de la marca</label>
              <input
                id={`${id}-name`}
                value={name}
                disabled={saving}
                onChange={(event) => {
                  setName(event.target.value);
                  setError("");
                }}
                placeholder="Ej. Clínica Dental Sonrisa"
                maxLength={120}
                autoComplete="off"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${id}-error` : undefined}
                className={inputCls}
              />
              {error && <p id={`${id}-error`} role="alert" className="text-sm text-danger">{error}</p>}
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
