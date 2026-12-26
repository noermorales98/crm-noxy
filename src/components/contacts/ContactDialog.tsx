"use client";

import { useEffect, useId, useState } from "react";
import FormError from "@/src/components/vault/FormError";
import { Button, Dialog } from "@/src/components/ui";
import { useConfirm } from "@/src/context/ConfirmContext";
import { contactCompany, matchCompany } from "@/src/lib/contact-company";
import { input as inputCls } from "@/src/lib/crm-ui";
import { changedFields, foldText, vaultRequest } from "@/src/lib/vault-ui";
import type { CreatePrefill } from "@/src/hooks/useCreateIntent";
import CompanyField, { type CompanyOption } from "./CompanyField";

export type ContactRow = {
  id: string;
  firstName: string;
  lastName?: string | null;
  email?: string | null;
  phone?: string | null;
  companyId?: string | null;
  company?: { id: string; name: string } | null;
  /** Empresa escrita a mano, sin ficha. */
  companyName?: string | null;
};

export const fullName = (contact: Pick<ContactRow, "firstName" | "lastName">) => `${contact.firstName} ${contact.lastName ?? ""}`.trim();

const LABEL = "text-sm font-semibold text-text-primary";
const EMAIL = /^\S+@\S+\.\S+$/;

type ContactDialogProps = {
  /** Sin él, la ventana crea un contacto. */
  contact?: ContactRow | null;
  /** Nombre o correo ya escritos en el buscador. */
  prefill?: CreatePrefill;
  /** Para avisar de un correo repetido. */
  others?: ContactRow[];
  onClose: () => void;
  /** `hidden`: su empresa tiene los contactos ocultos, así que no debe salir en las listas. */
  onSaved: (contact: ContactRow, hidden: boolean) => void;
};

export default function ContactDialog({ contact = null, prefill, others = [], onClose, onSaved }: ContactDialogProps) {
  const id = useId();
  const { confirm } = useConfirm();
  const [initial] = useState(() => ({
    firstName: contact?.firstName ?? prefill?.name ?? "",
    lastName: contact?.lastName ?? "",
    email: contact?.email ?? prefill?.to ?? "",
    phone: contact?.phone ?? "",
    companyId: contact?.company?.id ?? "",
    company: (contact && contactCompany(contact)) ?? "",
  }));
  const [form, setForm] = useState(initial);
  const [createCompany, setCreateCompany] = useState(false);
  const [companies, setCompanies] = useState<CompanyOption[]>([]);
  const [load, setLoad] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState<{ firstName?: string; email?: string }>({});

  // Se piden al abrir, no al entrar en la pantalla: una empresa recién creada ya sale en la lista.
  useEffect(() => {
    let cancelled = false;
    void vaultRequest<CompanyOption[]>("cargar las empresas", "/api/companies").then((result) => {
      if (cancelled) return;
      if (result.ok && Array.isArray(result.data)) {
        setCompanies([...result.data].sort((a, b) => a.name.localeCompare(b.name, "es")));
        setLoad("ready");
      } else setLoad("error");
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const set = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));

  // La elegida, o la que se llama igual que lo escrito: así no nace un duplicado en texto de una ficha que ya existe.
  const linked: CompanyOption | null = form.companyId
    ? (companies.find((company) => company.id === form.companyId) ?? { id: form.companyId, name: form.company })
    : matchCompany(companies, form.company);

  const email = foldText(form.email);
  const twin = email && email !== foldText(initial.email) ? others.find((other) => other.id !== contact?.id && other.email && foldText(other.email) === email) : undefined;

  async function close() {
    const dirty = Object.keys(changedFields(initial, form)).length > 0;
    if (dirty && !(await confirm({ title: "¿Descartar lo escrito?", description: contact ? "Los cambios de este contacto no se han guardado." : "El contacto no se ha creado.", confirmText: "Descartar", cancelText: "Seguir editando", variant: "warning" }))) return;
    onClose();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    const problems = {
      firstName: form.firstName.trim() ? undefined : "Escribe el nombre.",
      email: !form.email.trim() || EMAIL.test(form.email.trim()) ? undefined : "Este correo no está completo. Ejemplo: nombre@empresa.com",
    };
    setFieldError(problems);
    const first = problems.firstName ? "firstName" : problems.email ? "email" : null;
    if (first) {
      document.getElementById(`${id}-${first}`)?.focus();
      return;
    }
    setError("");
    setSaving(true);
    const result = await vaultRequest<ContactRow>(contact ? "guardar el contacto" : "crear el contacto", "/api/contacts", contact ? "PUT" : "POST", {
      ...(contact ? { id: contact.id } : {}),
      firstName: form.firstName,
      lastName: form.lastName,
      email: form.email,
      phone: form.phone,
      companyId: linked?.id ?? null,
      companyName: linked ? null : form.company.trim() || null,
      createCompany: !linked && createCompany,
    });
    setSaving(false);
    if (!result.ok) return setError(result.error);
    onSaved(result.data, Boolean(linked?.hideContacts));
  }

  const field = (key: "firstName" | "lastName" | "email" | "phone", label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => {
    const problem = key === "firstName" || key === "email" ? fieldError[key] : undefined;
    return (
      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor={`${id}-${key}`} className={LABEL}>{label}</label>
        <input
          id={`${id}-${key}`}
          value={form[key]}
          maxLength={190}
          autoComplete="off"
          onChange={(event) => {
            set(key, event.target.value);
            if (problem) setFieldError((current) => ({ ...current, [key]: undefined }));
          }}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? `${id}-${key}-error` : undefined}
          className={inputCls}
          {...props}
        />
        {problem && <p id={`${id}-${key}-error`} role="alert" className="text-sm text-danger">{problem}</p>}
      </div>
    );
  };

  return (
    <Dialog
      title={contact ? "Editar contacto" : "Nuevo contacto"}
      busy={saving}
      onClose={() => void close()}
      footer={
        <>
          <Button variant="ghost" disabled={saving} onClick={() => void close()}>Cancelar</Button>
          <Button type="submit" form={`${id}-form`} loading={saving}>{contact ? "Guardar cambios" : "Crear contacto"}</Button>
        </>
      }
    >
      <form id={`${id}-form`} onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {field("firstName", "Nombre")}
          {field("lastName", "Apellido (opcional)")}
        </div>
        {field("email", "Correo (opcional)", { type: "email", inputMode: "email", placeholder: "nombre@empresa.com" })}
        {twin && <p role="status" className="rounded-control bg-warning-soft px-3 py-2 text-sm text-warning">{fullName(twin)} ya tiene este correo. Puedes guardar igual, pero quedarán dos contactos con el mismo.</p>}
        {field("phone", "Teléfono (opcional)", { type: "tel", inputMode: "tel", placeholder: "+52 55 1234 5678" })}
        <CompanyField
          id={`${id}-company`}
          text={form.company}
          linked={linked}
          companies={companies}
          load={load}
          onRetry={() => {
            setLoad("loading");
            setAttempt((current) => current + 1);
          }}
          onType={(text) => setForm((current) => ({ ...current, company: text, companyId: "" }))}
          onPick={(company) => setForm((current) => ({ ...current, company: company.name, companyId: company.id }))}
          create={createCompany}
          onCreateChange={setCreateCompany}
        />
        <FormError>{error}</FormError>
      </form>
    </Dialog>
  );
}
