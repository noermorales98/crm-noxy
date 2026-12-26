"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import FormError from "@/src/components/vault/FormError";
import ProjectIcon, { PROJECT_ICONS } from "@/src/components/ProjectIcon";
import { Button, Dialog } from "@/src/components/ui";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useToast } from "@/src/context/ToastContext";
import { input as inputCls } from "@/src/lib/crm-ui";
import type { ProjectInfo } from "@/src/lib/project-ui";
import { changedFields, vaultRequest } from "@/src/lib/vault-ui";

type Option = { id: string; name: string };
type Company = Option & { smtpHost?: string | null };
type Person = { id: string; firstName: string; lastName?: string | null };
type Options = { companyId: Option[]; clientId: Option[]; contactId: Option[]; emailAccountCompanyId: Option[] };

const NO_OPTIONS: Options = { companyId: [], clientId: [], contactId: [], emailAccountCompanyId: [] };
const LABEL = "text-sm font-semibold text-text-primary";

/** `null` si falla: el resto del formulario sigue funcionando y se ofrece reintentar. */
async function list<T>(url: string): Promise<T[] | null> {
  const result = await vaultRequest<T[]>("cargar las opciones", url);
  return result.ok && Array.isArray(result.data) ? result.data : null;
}

/** Editar los datos de un proyecto: nombre, descripción, icono y con quién está vinculado. */
export default function ProjectDialog({ project, onClose }: { project: ProjectInfo; onClose: () => void }) {
  const id = useId();
  const router = useRouter();
  const { confirm } = useConfirm();
  const { addToast } = useToast();
  const [initial] = useState(() => ({
    name: project.name,
    description: project.description ?? "",
    icon: project.icon ?? "folder",
    companyId: project.company?.id ?? "",
    clientId: project.client?.id ?? "",
    contactId: project.contact?.id ?? "",
    emailAccountCompanyId: project.mailAccount?.id ?? "",
  }));
  const [form, setForm] = useState(initial);
  const [options, setOptions] = useState(NO_OPTIONS);
  const [load, setLoad] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [nameError, setNameError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void Promise.all([list<Company>("/api/companies"), list<Option>("/api/clients"), list<Person>("/api/contacts")]).then(([companies, clients, contacts]) => {
      if (cancelled) return;
      setOptions({
        companyId: companies ?? [],
        clientId: clients ?? [],
        contactId: (contacts ?? []).map((row) => ({ id: row.id, name: `${row.firstName} ${row.lastName ?? ""}`.trim() })),
        emailAccountCompanyId: (companies ?? []).filter((row) => row.smtpHost),
      });
      setLoad(companies && clients && contacts ? "ready" : "error");
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const set = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));

  async function close() {
    const dirty = Object.keys(changedFields(initial, form)).length > 0;
    if (dirty && !(await confirm({ title: "¿Descartar los cambios?", description: "Los cambios de este proyecto no se han guardado.", confirmText: "Descartar", cancelText: "Seguir editando", variant: "warning" }))) return;
    onClose();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    if (!form.name.trim()) {
      setNameError("Escribe el nombre del proyecto.");
      document.getElementById(`${id}-name`)?.focus();
      return;
    }
    const fields = changedFields(initial, form);
    if (Object.keys(fields).length === 0) return onClose();
    setError("");
    setSaving(true);
    const result = await vaultRequest("guardar el proyecto", `/api/projects/${project.id}`, "PUT", { fields });
    setSaving(false);
    if (!result.ok) return setError(result.error);
    addToast("Cambios guardados.", "success");
    onClose();
    router.refresh();
  }

  // Lo que el proyecto ya tiene vinculado siempre está en la lista, aunque su desplegable no haya cargado.
  const select = (key: keyof Options, label: string, none: string, current: Option | null, hint?: string) => (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={`${id}-${key}`} className={LABEL}>{label}</label>
      <select id={`${id}-${key}`} value={form[key]} onChange={(event) => set(key, event.target.value)} aria-describedby={hint ? `${id}-${key}-hint` : undefined} className={inputCls}>
        <option value="">{none}</option>
        {(current && !options[key].some((option) => option.id === current.id) ? [current, ...options[key]] : options[key]).map((option) => (
          <option key={option.id} value={option.id}>{option.name}</option>
        ))}
      </select>
      {hint && <p id={`${id}-${key}-hint`} className="text-xs text-text-secondary">{hint}</p>}
    </div>
  );

  return (
    <Dialog
      wide
      title="Editar proyecto"
      busy={saving}
      onClose={() => void close()}
      footer={
        <>
          <Button variant="ghost" disabled={saving} onClick={() => void close()}>Cancelar</Button>
          <Button type="submit" form={`${id}-form`} loading={saving}>Guardar cambios</Button>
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
            aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? `${id}-name-error` : undefined}
            onChange={(event) => {
              set("name", event.target.value);
              setNameError("");
            }}
            className={inputCls}
          />
          {nameError && <p id={`${id}-name-error`} role="alert" className="text-sm text-danger">{nameError}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-description`} className={LABEL}>Descripción</label>
          <textarea id={`${id}-description`} rows={2} value={form.description} onChange={(event) => set("description", event.target.value)} placeholder="Qué se entrega y qué hay que tener en cuenta" className={`${inputCls} resize-y`} />
        </div>
        <fieldset className="flex flex-col gap-1.5">
          <legend className={`${LABEL} mb-1.5`}>Icono</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {PROJECT_ICONS.map((option) => (
              <label
                key={option.id}
                className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-control border px-3 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus ${
                  form.icon === option.id ? "border-line bg-nav-active font-semibold text-[var(--nav-active-ink)]" : "border-line text-text-secondary-strong hover:bg-nav-hover"
                }`}
              >
                <input type="radio" name={`${id}-icon`} value={option.id} checked={form.icon === option.id} onChange={() => set("icon", option.id)} className="sr-only" />
                <ProjectIcon icon={option.id} size={18} />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>
        {load === "loading" && <p role="status" className="text-sm text-text-secondary">Cargando clientes, empresas y contactos…</p>}
        {load === "error" && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-warning-soft px-3 py-2 text-sm text-warning">
            <span>Faltan opciones en algún desplegable. Lo que ya estaba elegido se conserva.</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setLoad("loading");
                setAttempt((count) => count + 1);
              }}
            >
              Reintentar
            </Button>
          </div>
        )}
        <div className="grid items-start gap-x-3 gap-y-4 sm:grid-cols-2">
          {select("clientId", "Cliente", "Sin cliente", project.client, "Marca de Suscripciones a la que pertenece.")}
          {select("companyId", "Empresa", "Sin empresa", project.company)}
          {select("contactId", "Contacto", "Sin contacto", project.contact)}
          {select("emailAccountCompanyId", "Cuenta de correo", "Sin cuenta de correo", project.mailAccount, "Su bandeja se ve en la pestaña Correo. Solo salen las empresas con correo configurado.")}
        </div>
        <FormError>{error}</FormError>
      </form>
    </Dialog>
  );
}
