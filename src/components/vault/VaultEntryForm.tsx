"use client";

import { useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { EyeIcon, ViewOffIcon } from "@hugeicons/core-free-icons";
import { input as inputCls } from "@/src/lib/crm-ui";
import { Button } from "@/src/components/ui";
import { useConfirm } from "@/src/context/ConfirmContext";
import { changedFields } from "@/src/lib/vault-ui";
import FormError from "./FormError";
import { SOCIAL_PLATFORMS, type VaultEntry, type VaultFields } from "./constants";

const labelCls = "text-sm font-medium text-text-primary";

/**
 * Formulario de un acceso, para crear y para editar. Al editar manda solo lo que cambió. Si falla, se queda abierto con
 * lo escrito y dice qué pasó. Escape cancela; si hay algo escrito, pregunta antes.
 */
export default function VaultEntryForm({
  kind,
  entry,
  onSubmit,
  onCancel,
}: {
  kind: "credential" | "social";
  entry?: VaultEntry;
  /** Devuelve el texto del fallo, o `null` si guardó. */
  onSubmit: (values: Partial<VaultFields>) => Promise<string | null>;
  onCancel: () => void;
}) {
  const id = useId();
  const confirm = useConfirm().confirm;
  const [initial] = useState<VaultFields>(() => ({
    label: entry?.label ?? (kind === "social" ? "instagram" : ""),
    username: entry?.username ?? "",
    password: entry?.password ?? "",
    url: entry?.url ?? "",
    notes: entry?.notes ?? "",
  }));
  const [form, setForm] = useState(initial);
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  // El estado tarda un render: esto frena también el segundo clic de un doble clic.
  const busy = useRef(false);
  const set = (key: keyof VaultFields) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy.current) return;
    if (!form.label.trim()) return setError("Escribe un nombre para el acceso.");
    if (kind === "social" && !form.url.trim()) return setError("Escribe la dirección de la red social.");
    const values = entry ? changedFields(initial, form) : form;
    if (Object.keys(values).length === 0) return onCancel();
    busy.current = true;
    setSaving(true);
    setError("");
    const failure = await onSubmit(values);
    busy.current = false;
    setSaving(false);
    if (failure) setError(failure);
  }

  async function onKeyDown(event: KeyboardEvent) {
    if (event.key !== "Escape" || busy.current) return;
    event.preventDefault();
    event.stopPropagation();
    const dirty = Object.keys(changedFields(initial, form)).length > 0;
    if (dirty && !(await confirm({ title: "¿Descartar lo escrito?", description: "Los cambios de este acceso no se han guardado.", confirmText: "Descartar", cancelText: "Seguir editando", variant: "warning" }))) return;
    onCancel();
  }

  const url = (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`${id}-url`} className={labelCls}>{kind === "social" ? "Dirección" : "Página de acceso (opcional)"}</label>
      <input id={`${id}-url`} value={form.url} onChange={set("url")} className={inputCls} inputMode="url" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="https://…" />
    </div>
  );

  return (
    <form onSubmit={submit} onKeyDown={onKeyDown} noValidate aria-label={entry ? `Editar ${entry.label}` : kind === "social" ? "Nueva red social" : "Nueva contraseña"} className="flex flex-col gap-4 p-4">
      {entry?.unreadable && (
        <p className="rounded-control bg-danger-soft px-3 py-2.5 text-sm text-danger">
          La contraseña o las notas guardadas no se pueden leer. Si dejas esos campos vacíos, se conserva lo guardado; si escribes, lo reemplazas.
        </p>
      )}
      {kind === "social" ? (
        <>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-label`} className={labelCls}>Red social</label>
            <select id={`${id}-label`} autoFocus value={form.label} onChange={set("label")} className={inputCls}>
              {SOCIAL_PLATFORMS.map((platform) => (
                <option key={platform.value} value={platform.value}>{platform.label}</option>
              ))}
            </select>
          </div>
          {url}
        </>
      ) : (
        <>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-label`} className={labelCls}>Nombre del acceso</label>
            <input id={`${id}-label`} autoFocus required value={form.label} onChange={set("label")} className={inputCls} autoComplete="off" placeholder="Ej. cPanel, WordPress, Google Ads" />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-user`} className={labelCls}>Usuario o correo</label>
            <input id={`${id}-user`} value={form.username} onChange={set("username")} className={inputCls} autoComplete="off" autoCapitalize="none" spellCheck={false} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-pass`} className={labelCls}>Contraseña</label>
            <div className="relative">
              <input id={`${id}-pass`} type={show ? "text" : "password"} value={form.password} onChange={set("password")} className={`${inputCls} pr-13!`} autoComplete="new-password" autoCapitalize="none" spellCheck={false} />
              <button
                type="button"
                onClick={() => setShow((value) => !value)}
                aria-label={show ? "Ocultar contraseña" : "Mostrar contraseña"}
                className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-control text-text-secondary hover:text-text-primary"
              >
                <HugeiconsIcon icon={show ? ViewOffIcon : EyeIcon} size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
          {url}
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${id}-notes`} className={labelCls}>Notas (opcional)</label>
            <textarea id={`${id}-notes`} value={form.notes} onChange={set("notes")} className={`${inputCls} resize-y`} rows={2} />
          </div>
        </>
      )}
      <FormError>{error}</FormError>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel} disabled={saving}>Cancelar</Button>
        <Button type="submit" loading={saving}>{saving ? "Guardando…" : "Guardar"}</Button>
      </div>
    </form>
  );
}
