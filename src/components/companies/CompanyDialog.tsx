"use client";

import { useId, useState } from "react";
import FormError from "@/src/components/vault/FormError";
import { Button, Dialog } from "@/src/components/ui";
import { CompanyIconPicker, type CompanyIconKey } from "@/src/components/ui/EntityIcon";
import { useConfirm } from "@/src/context/ConfirmContext";
import { matchCompany } from "@/src/lib/contact-company";
import { input as inputCls } from "@/src/lib/crm-ui";
import { changedFields, vaultRequest } from "@/src/lib/vault-ui";

export type CompanyRow = {
  id: string;
  name: string;
  industry?: string | null;
  website?: string | null;
  hideContacts?: boolean;
  smtpHost?: string | null;
  _count?: { contacts?: number };
};

const LABEL = "text-sm font-semibold text-text-primary";

type CompanyDialogProps = {
  company?: CompanyRow | null;
  /** Nombre ya escrito en el buscador. */
  prefillName?: string;
  others: CompanyRow[];
  icon: CompanyIconKey;
  onClose: () => void;
  onSaved: (company: CompanyRow, icon: CompanyIconKey) => void;
};

export default function CompanyDialog({ company = null, prefillName = "", others, icon, onClose, onSaved }: CompanyDialogProps) {
  const id = useId();
  const { confirm } = useConfirm();
  const [initial] = useState<Record<"name" | "website" | "industry" | "icon", string>>(() => ({ name: company?.name ?? prefillName, website: company?.website ?? "", industry: company?.industry ?? "", icon }));
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [nameError, setNameError] = useState("");
  const twin = matchCompany(others.filter((other) => other.id !== company?.id), form.name);

  const set = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));

  async function close() {
    const dirty = Object.keys(changedFields(initial, form)).length > 0;
    if (dirty && !(await confirm({ title: "¿Descartar lo escrito?", description: company ? "Los cambios de esta empresa no se han guardado." : "La empresa no se ha creado.", confirmText: "Descartar", cancelText: "Seguir editando", variant: "warning" }))) return;
    onClose();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!form.name.trim()) {
      setNameError("Escribe el nombre de la empresa.");
      document.getElementById(`${id}-name`)?.focus();
      return;
    }
    setError("");
    setSaving(true);
    const result = await vaultRequest<CompanyRow>(company ? "guardar la empresa" : "crear la empresa", "/api/companies", company ? "PUT" : "POST", {
      ...(company ? { id: company.id } : {}),
      name: form.name.trim(),
      website: form.website.trim(),
      industry: form.industry.trim(),
    });
    setSaving(false);
    if (!result.ok) return setError(result.error);
    onSaved(result.data, form.icon as CompanyIconKey);
  }

  return (
    <Dialog
      title={company ? "Editar empresa" : "Nueva empresa"}
      busy={saving}
      onClose={() => void close()}
      footer={
        <>
          <Button variant="ghost" disabled={saving} onClick={() => void close()}>Cancelar</Button>
          <Button type="submit" form={`${id}-form`} loading={saving}>{company ? "Guardar cambios" : "Crear empresa"}</Button>
        </>
      }
    >
      <form id={`${id}-form`} onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-name`} className={LABEL}>Nombre</label>
          <input
            id={`${id}-name`}
            value={form.name}
            maxLength={190}
            autoComplete="off"
            onChange={(event) => {
              set("name", event.target.value);
              setNameError("");
            }}
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? `${id}-name-error` : undefined}
            className={inputCls}
          />
          {nameError && <p id={`${id}-name-error`} role="alert" className="text-sm text-danger">{nameError}</p>}
          {twin && <p role="status" className="rounded-control bg-warning-soft px-3 py-2 text-sm text-warning">Ya tienes una empresa llamada «{twin.name}». Si guardas, quedarán dos.</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-website`} className={LABEL}>Sitio web (opcional)</label>
          <input id={`${id}-website`} value={form.website} maxLength={190} inputMode="url" autoCapitalize="none" autoComplete="off" onChange={(event) => set("website", event.target.value)} placeholder="empresa.com" className={inputCls} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-industry`} className={LABEL}>Industria (opcional)</label>
          <input id={`${id}-industry`} value={form.industry} maxLength={190} autoComplete="off" onChange={(event) => set("industry", event.target.value)} placeholder="Tecnología, comercio…" className={inputCls} />
        </div>
        <div className="flex flex-col gap-1.5">
          <span className={LABEL}>Icono</span>
          <CompanyIconPicker value={form.icon as CompanyIconKey} onChange={(next) => set("icon", next)} />
          <p className="text-xs text-text-secondary">Solo se ve en este navegador.</p>
        </div>
        <FormError>{error}</FormError>
      </form>
    </Dialog>
  );
}
