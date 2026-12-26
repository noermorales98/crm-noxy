"use client";

import { useEffect, useId, useState } from "react";
import ProjectIcon, { PROJECT_ICONS } from "@/src/components/ProjectIcon";
import { Button, SearchSelect, type SearchOption } from "@/src/components/ui";
import { input as inputCls } from "@/src/lib/crm-ui";
import { pickClient, type ClientOption, type ProjectForm } from "@/src/lib/project-form";
import type { ProjectInfo } from "@/src/lib/project-ui";
import { changedFields, vaultRequest } from "@/src/lib/vault-ui";

type Company = SearchOption & { smtpHost?: string | null };
type Person = { id: string; firstName: string; lastName?: string | null };
type Options = { companyId: Company[]; clientId: ClientOption[]; contactId: SearchOption[] };

const NO_OPTIONS: Options = { companyId: [], clientId: [], contactId: [] };
const LABEL = "text-sm font-semibold text-text-primary";

/** `null` si falla: el resto del formulario sigue funcionando y se ofrece reintentar. */
async function list<T>(url: string): Promise<T[] | null> {
  const result = await vaultRequest<T[]>("cargar las opciones", url);
  return result.ok && Array.isArray(result.data) ? result.data : null;
}

/** Estado del formulario de un proyecto: lo comparten la pantalla de crear, su ventana y «Editar proyecto». */
export function useProjectForm(project: ProjectInfo | null, name = "") {
  const id = useId();
  const [initial] = useState<ProjectForm>(() => ({
    name: project?.name ?? name,
    description: project?.description ?? "",
    icon: project?.icon ?? "folder",
    companyId: project?.company?.id ?? "",
    clientId: project?.client?.id ?? "",
    contactId: project?.contact?.id ?? "",
    emailAccountCompanyId: project?.mailAccount?.id ?? "",
  }));
  const [form, setForm] = useState(initial);
  /** Último cliente elegido, aunque ya se haya quitado. */
  const [lastClient, setLastClient] = useState("");
  const [options, setOptions] = useState(NO_OPTIONS);
  const [load, setLoad] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const [nameError, setNameError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void Promise.all([list<Company>("/api/companies"), list<ClientOption>("/api/clients"), list<Person>("/api/contacts")]).then(([companies, clients, contacts]) => {
      if (cancelled) return;
      setOptions({
        companyId: companies ?? [],
        clientId: clients ?? [],
        contactId: (contacts ?? []).map((row) => ({ id: row.id, name: `${row.firstName} ${row.lastName ?? ""}`.trim() })),
      });
      setLoad(companies && clients && contacts ? "ready" : "error");
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  return {
    id,
    project,
    form,
    options,
    load,
    nameError,
    changes: changedFields(initial, form),
    set: (key: keyof ProjectForm, value: string) => {
      if (key === "name") setNameError("");
      if (key === "clientId" && form.clientId) setLastClient(form.clientId);
      setForm((current) => (key === "clientId" ? pickClient(current, value, options.clientId, current.clientId || lastClient) : { ...current, [key]: value }));
    },
    retry: () => {
      setLoad("loading");
      setAttempt((count) => count + 1);
    },
    /** Falso si falta el nombre: lo dice junto al campo y lleva allí el foco. */
    check: () => {
      if (form.name.trim()) return true;
      setNameError("Escribe el nombre.");
      document.getElementById(`${id}-name`)?.focus();
      return false;
    },
  };
}
type Fields = { fields: ReturnType<typeof useProjectForm> };

/** Qué es: nombre, descripción e icono. */
export function ProjectBasics({ fields: { id, form, set, nameError } }: Fields) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-name`} className={LABEL}>Nombre</label>
        <input
          id={`${id}-name`}
          value={form.name}
          maxLength={190}
          autoComplete="off"
          placeholder="Ej. Sitio web de Acme"
          aria-invalid={nameError ? true : undefined}
          aria-describedby={nameError ? `${id}-name-error` : undefined}
          onChange={(event) => set("name", event.target.value)}
          className={inputCls}
        />
        {nameError && <p id={`${id}-name-error`} role="alert" className="text-sm text-danger">{nameError}</p>}
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-description`} className={LABEL}>Descripción (opcional)</label>
        <textarea id={`${id}-description`} rows={2} value={form.description} onChange={(event) => set("description", event.target.value)} placeholder="Qué se entrega y qué hay que tener en cuenta" className={`${inputCls} resize-y`} />
      </div>
      <fieldset>
        <legend className={`${LABEL} mb-1.5`}>
          Icono: <span className="font-normal text-text-secondary">{PROJECT_ICONS.find((option) => option.id === form.icon)?.label ?? "Carpeta"}</span>
        </legend>
        <div className="flex gap-2">
          {PROJECT_ICONS.map((option) => (
            <label
              key={option.id}
              title={option.label}
              className={`flex h-11 min-w-0 flex-1 cursor-pointer items-center justify-center rounded-control border has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-focus sm:max-w-14 lg:h-10 ${
                form.icon === option.id ? "border-text-primary bg-nav-active text-[var(--nav-active-ink)]" : "border-line text-text-secondary-strong hover:bg-nav-hover"
              }`}
            >
              <input type="radio" name={`${id}-icon`} value={option.id} checked={form.icon === option.id} onChange={() => set("icon", option.id)} aria-label={option.label} className="sr-only" />
              <ProjectIcon icon={option.id} size={18} />
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}

/** Para quién es: cliente, empresa, contacto y la cuenta de correo que se ve dentro. Nada es obligatorio. */
export function ProjectLinks({ fields: { id, form, set, options, load, retry, project }, className = "" }: Fields & { className?: string }) {
  // Lo que el proyecto ya tiene vinculado siempre está en la lista, aunque no haya cargado.
  const picker = (key: "clientId" | "companyId" | "contactId" | "emailAccountCompanyId", label: string, none: string, rows: SearchOption[], current: SearchOption | null | undefined, hint?: string) => (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label id={`${id}-${key}-label`} htmlFor={`${id}-${key}`} className={LABEL}>{label}</label>
      <SearchSelect
        id={`${id}-${key}`}
        none={load === "loading" ? "Cargando…" : none}
        value={form[key]}
        onChange={(value) => set(key, value)}
        options={current && !rows.some((option) => option.id === current.id) ? [current, ...rows] : rows}
        describedBy={hint ? `${id}-${key}-hint` : undefined}
      />
      {hint && <p id={`${id}-${key}-hint`} className="text-xs text-text-secondary">{hint}</p>}
    </div>
  );
  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className={`grid items-start gap-x-3 gap-y-4 ${className}`}>
        {picker("clientId", "Cliente", "Sin cliente", options.clientId, project?.client, "De Suscripciones. Rellena su empresa y su contacto.")}
        {picker("companyId", "Empresa", "Sin empresa", options.companyId, project?.company)}
        {picker("contactId", "Contacto", "Sin contacto", options.contactId, project?.contact)}
        {picker("emailAccountCompanyId", "Cuenta de correo", "Sin cuenta", options.companyId.filter((row) => row.smtpHost), project?.mailAccount, "Su bandeja se verá dentro del proyecto.")}
      </div>
      {load === "error" && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-warning-soft px-3 py-2 text-sm text-warning">
          <span>Faltan opciones: alguna lista no cargó. Lo elegido se conserva.</span>
          <Button size="sm" variant="outline" onClick={retry}>Reintentar</Button>
        </div>
      )}
    </div>
  );
}
