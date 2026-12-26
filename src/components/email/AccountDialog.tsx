"use client";

import { useCallback, useEffect, useId, useRef, useState, type ComponentProps } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon } from "@hugeicons/core-free-icons";
import { Button, ErrorState, Skeleton, useDialog } from "@/src/components/ui";
import { useToast } from "@/src/context/ToastContext";
import { useConfirm } from "@/src/context/ConfirmContext";
import { PASSWORD_AGAIN, passwordChange } from "@/src/lib/mail-target";
import type { MailCompany } from "./types";

type Form = {
  smtpHost: string; smtpPort: string; smtpUser: string; smtpPass: string; smtpFromEmail: string; smtpSecure: boolean;
  imapHost: string; imapPort: string; imapUser: string; imapPass: string; imapSecure: boolean;
};

const EMPTY: Form = {
  smtpHost: "", smtpPort: "465", smtpUser: "", smtpPass: "", smtpFromEmail: "", smtpSecure: true,
  imapHost: "", imapPort: "993", imapUser: "", imapPass: "", imapSecure: true,
};

type AccountDialogProps = {
  /** `null`: conectar una cuenta nueva; primero se elige la empresa. */
  companyId: string | null;
  companies: MailCompany[];
  onClose: () => void;
  onSaved: () => void;
  onRemoved: (companyId: string) => void;
  /** Volver a leer todo el historial de esta cuenta. */
  onResync: (companyId: string) => void;
};

function Field({ label, hint, className = "", ...input }: { label: string; hint?: string; className?: string } & ComponentProps<"input">) {
  const id = useId();
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <label htmlFor={id} className="text-xs font-medium text-text-secondary">{label}</label>
      <input
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="min-h-11 w-full rounded-control border border-line bg-surface-elevated px-3 text-sm text-text-primary placeholder:text-text-secondary lg:min-h-10"
        {...input}
      />
      {hint && <p id={`${id}-hint`} className="text-xs text-text-secondary">{hint}</p>}
    </div>
  );
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-text-primary sm:col-span-3 lg:min-h-10">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 min-h-0! min-w-0!" />
      {label}
    </label>
  );
}

export function AccountDialog({ companyId: initialId, companies, onClose, onSaved, onRemoved, onResync }: AccountDialogProps) {
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const dialogRef = useRef<HTMLDivElement>(null);
  const smtpHostRef = useRef<HTMLInputElement>(null);
  const [companyId, setCompanyId] = useState(initialId ?? "");
  const [form, setForm] = useState<Form>(EMPTY);
  const [saved, setSaved] = useState<Form>(EMPTY);
  /** Si el servidor ya guarda una contraseña de cada lado; nunca llega cuál es. */
  const [stored, setStored] = useState({ smtp: false, imap: false });
  /** Se queda dentro del formulario: un aviso que se va solo no deja corregir. */
  const [error, setError] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">(initialId ? "loading" : "idle");
  const [busy, setBusy] = useState<"save" | "test" | "remove" | null>(null);
  const company = companies.find((c) => c.id === companyId);
  const connected = Boolean(company?.smtpHost || company?.imapHost);
  const set = (patch: Partial<Form>) => setForm((prev) => ({ ...prev, ...patch }));
  const dirty = (Object.keys(form) as (keyof Form)[]).some((key) => form[key] !== saved[key]);
  /** Cambió el servidor de una cuenta ya guardada: la contraseña anterior no vale para el nuevo. */
  const needsPassword = (kind: "smtp" | "imap") => {
    const target = (from: Form) => ({ host: from[`${kind}Host`], port: from[`${kind}Port`], user: from[`${kind}User`], secure: from[`${kind}Secure`] });
    return passwordChange(kind, { ...target(saved), hasPassword: stored[kind] }, { ...target({ ...form, [`${kind}Host`]: form[`${kind}Host`].trim(), [`${kind}User`]: form[`${kind}User`].trim() }), password: form[`${kind}Pass`] }) === "ask";
  };
  const requestClose = async () => {
    if (busy) return;
    if (dirty && !(await confirm({
      title: "¿Descartar los cambios?",
      description: "Lo que cambiaste en esta cuenta no se guardará.",
      confirmText: "Descartar",
      cancelText: "Seguir editando",
      variant: "warning",
    }))) return;
    onClose();
  };
  useDialog(dialogRef, true, () => void requestClose());

  // Sin leer antes lo guardado no se muestra el formulario: guardarlo en blanco borraría la cuenta.
  const request = useRef(0);
  const load = useCallback(async (id: string) => {
    const current = ++request.current;
    setState("loading");
    setError("");
    try {
      const [smtpRes, imapRes] = await Promise.all([fetch(`/api/companies/${id}/smtp`), fetch(`/api/companies/${id}/imap`)]);
      if (!smtpRes.ok || !imapRes.ok) throw new Error("load");
      const [smtp, imap] = await Promise.all([smtpRes.json(), imapRes.json()]);
      if (current !== request.current) return;
      const loaded: Form = {
        smtpHost: smtp.smtpHost || "", smtpPort: String(smtp.smtpPort || 465), smtpUser: smtp.smtpUser || "", smtpPass: "",
        smtpFromEmail: smtp.smtpFromEmail || "", smtpSecure: smtp.smtpSecure ?? true,
        imapHost: imap.imapHost || "", imapPort: String(imap.imapPort || 993), imapUser: imap.imapUser || "", imapPass: "", imapSecure: imap.imapSecure ?? true,
      };
      setForm(loaded);
      setSaved(loaded);
      setStored({ smtp: Boolean(smtp.hasPassword), imap: Boolean(imap.hasPassword) });
      setState("ready");
    } catch {
      if (current === request.current) setState("error");
    }
  }, []);
  useEffect(() => {
    if (companyId) void load(companyId);
  }, [companyId, load]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (state !== "ready" || busy) return;
    if (!form.smtpHost.trim() && !form.imapHost.trim()) {
      setError("Escribe el servidor de envío, el de recepción o ambos.");
      smtpHostRef.current?.focus();
      return;
    }
    // Antes de enviar nada: si una mitad se guardara y la otra no, quedaría a medias.
    const missing = (["smtp", "imap"] as const).find(needsPassword);
    if (missing) {
      setError(`${missing === "smtp" ? "Envío" : "Recepción"}: ${PASSWORD_AGAIN}`);
      dialogRef.current?.querySelector<HTMLInputElement>(`[name="${missing}Pass"]`)?.focus();
      return;
    }
    setError("");
    setBusy("save");
    const patch = (path: "smtp" | "imap", body: object) =>
      fetch(`/api/companies/${companyId}/${path}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    try {
      const [smtpRes, imapRes] = await Promise.all([
        patch("smtp", { smtpHost: form.smtpHost.trim(), smtpPort: form.smtpPort, smtpUser: form.smtpUser.trim(), smtpPass: form.smtpPass || undefined, smtpFromEmail: form.smtpFromEmail.trim(), smtpSecure: form.smtpSecure }),
        patch("imap", { imapHost: form.imapHost.trim(), imapPort: form.imapPort, imapUser: form.imapUser.trim(), imapPass: form.imapPass || undefined, imapSecure: form.imapSecure }),
      ]);
      if (smtpRes.ok && imapRes.ok) {
        addToast("Cuenta guardada.", "success");
        onSaved();
        onClose();
      } else {
        const failed = !smtpRes.ok && !imapRes.ok ? "la cuenta" : smtpRes.ok ? "la recepción (el envío sí se guardó)" : "el envío (la recepción sí se guardó)";
        const bad = smtpRes.ok ? imapRes : smtpRes;
        const reason = bad.status === 400 ? (await bad.json().catch(() => ({}))).error : null;
        setError(`No se pudo guardar ${failed}. ${reason || "Vuelve a intentarlo."}`);
      }
    } catch {
      setError("Sin conexión. No se guardó la cuenta.");
    } finally {
      setBusy(null);
    }
  };

  const testTo = form.smtpFromEmail.trim() || form.smtpUser.trim();
  const test = async () => {
    setError("");
    setBusy("test");
    try {
      const res = await fetch(`/api/companies/${companyId}/smtp/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ testEmail: testTo, smtpHost: form.smtpHost.trim(), smtpPort: form.smtpPort, smtpUser: form.smtpUser.trim(), smtpPass: form.smtpPass || undefined, smtpFromEmail: form.smtpFromEmail, smtpSecure: form.smtpSecure }),
      });
      if (res.ok) addToast(`El envío funciona. Mandamos una prueba a ${testTo}.`, "success");
      else setError((await res.json().catch(() => ({}))).error || "El envío no funciona. Revisa el servidor, el puerto, el usuario y la contraseña.");
    } catch {
      setError("Sin conexión. No se pudo probar el envío.");
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: "Quitar cuenta de correo",
      description: `Se desconectará ${company?.name || "esta cuenta"} y se eliminarán todos sus correos del CRM. La empresa no se borra. Esto no se puede deshacer.`,
      confirmText: "Quitar y borrar correos",
      cancelText: "Cancelar",
      variant: "danger",
    });
    if (!ok) return;
    setError("");
    setBusy("remove");
    try {
      const res = await fetch(`/api/companies/${companyId}/mail-account`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "No se pudo quitar la cuenta.");
        return;
      }
      addToast("Cuenta desconectada y correos eliminados.", "success");
      onRemoved(companyId);
      onClose();
    } catch {
      setError("Sin conexión. No se quitó la cuenta.");
    } finally {
      setBusy(null);
    }
  };

  const passwordHint = (kind: "smtp" | "imap") =>
    needsPassword(kind) ? PASSWORD_AGAIN : stored[kind] && !form[`${kind}Pass`] ? "Déjala en blanco para conservar la guardada." : undefined;

  return (
    <div data-mail className="fixed inset-0 z-[60] flex items-end justify-center bg-brand-obsidian/45 sm:items-center sm:p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-title"
        className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden border border-line bg-surface-elevated max-sm:rounded-t-surface sm:rounded-surface"
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line py-2 pl-5 pr-2">
          <h2 id="account-title" className="min-w-0 truncate text-base font-semibold text-text-primary">{initialId ? `Cuenta de ${company?.name ?? "correo"}` : "Conectar una cuenta"}</h2>
          <button type="button" onClick={() => void requestClose()} aria-label="Cerrar" className="flex size-11 shrink-0 items-center justify-center rounded-control text-text-secondary hover:bg-nav-hover hover:text-text-primary lg:size-10">
            <HugeiconsIcon icon={Cancel01Icon} size={18} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
          <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto p-5">
            {!initialId && (
              <div className="flex flex-col gap-1">
                <label htmlFor="account-company" className="text-xs font-medium text-text-secondary">Empresa</label>
                <select
                  id="account-company"
                  value={companyId}
                  onChange={(e) => setCompanyId(e.target.value)}
                  className="min-h-11 w-full rounded-control border border-line bg-surface-elevated px-3 text-sm text-text-primary lg:min-h-10"
                >
                  <option value="" disabled>Elige de qué empresa es el correo</option>
                  {companies.filter((c) => !c.smtpHost && !c.imapHost).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                {companies.every((c) => c.smtpHost || c.imapHost) && (
                  <p className="text-xs text-text-secondary">{companies.length === 0 ? "Aún no hay empresas. Crea una en" : "Todas tus empresas ya tienen cuenta. Crea otra en"} <a href="/companies" className="font-medium text-text-primary underline underline-offset-2">Empresas</a>.</p>
                )}
              </div>
            )}
            {state === "loading" && <Skeleton shape="rows" count={4} label="Cargando la configuración" />}
            {state === "error" && <ErrorState title="No se pudo leer la configuración guardada" onRetry={() => void load(companyId)} />}
            {state === "ready" && (
              <>
                <p className="text-sm text-text-secondary">Estos datos los da tu proveedor de correo. En Gmail la contraseña es una «contraseña de aplicación», no la de tu cuenta.</p>
                <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <legend className="mb-3 text-sm font-semibold text-text-primary">Enviar <span className="font-normal text-text-secondary">(SMTP)</span></legend>
                  <Field className="sm:col-span-2" label="Servidor" ref={smtpHostRef} placeholder="smtp.gmail.com" value={form.smtpHost} onChange={(e) => set({ smtpHost: e.target.value })} autoComplete="off" />
                  <Field label="Puerto" type="number" placeholder="465" value={form.smtpPort} onChange={(e) => set({ smtpPort: e.target.value })} />
                  <Field className="sm:col-span-3" label="Usuario" placeholder="tu@empresa.com" value={form.smtpUser} onChange={(e) => set({ smtpUser: e.target.value })} autoComplete="off" />
                  <Field className="sm:col-span-3" label="Contraseña" name="smtpPass" type="password" value={form.smtpPass} onChange={(e) => set({ smtpPass: e.target.value })} autoComplete="new-password" hint={passwordHint("smtp")} />
                  <Field className="sm:col-span-3" label="Dirección que verá quien lo reciba" type="email" placeholder="hola@empresa.com" value={form.smtpFromEmail} onChange={(e) => set({ smtpFromEmail: e.target.value })} />
                  <Check label="Conexión segura (SSL/TLS)" checked={form.smtpSecure} onChange={(smtpSecure) => set({ smtpSecure })} />
                  <div className="sm:col-span-3">
                    <Button size="sm" variant="outline" onClick={() => void test()} loading={busy === "test"} disabled={busy !== null || !form.smtpHost.trim() || !testTo}>
                      Probar el envío
                    </Button>
                    <p className="mt-1 text-xs text-text-secondary">{testTo ? `Manda un correo de prueba a ${testTo}.` : "Escribe el servidor y el usuario para poder probar."}</p>
                  </div>
                </fieldset>
                <fieldset className="grid grid-cols-1 gap-3 border-t border-line pt-5 sm:grid-cols-3">
                  <legend className="float-left mb-3 w-full text-sm font-semibold text-text-primary sm:col-span-3">Recibir <span className="font-normal text-text-secondary">(IMAP)</span></legend>
                  <Field className="sm:col-span-2" label="Servidor" placeholder="imap.gmail.com" value={form.imapHost} onChange={(e) => set({ imapHost: e.target.value })} autoComplete="off" />
                  <Field label="Puerto" type="number" placeholder="993" value={form.imapPort} onChange={(e) => set({ imapPort: e.target.value })} />
                  <Field className="sm:col-span-3" label="Usuario" placeholder="tu@empresa.com" value={form.imapUser} onChange={(e) => set({ imapUser: e.target.value })} autoComplete="off" />
                  <Field className="sm:col-span-3" label="Contraseña" name="imapPass" type="password" value={form.imapPass} onChange={(e) => set({ imapPass: e.target.value })} autoComplete="new-password" hint={passwordHint("imap")} />
                  <Check label="Conexión segura (SSL/TLS)" checked={form.imapSecure} onChange={(imapSecure) => set({ imapSecure })} />
                </fieldset>
                {connected && (
                  <div className="flex flex-col items-start gap-1 border-t border-line pt-4">
                    {company?.imapHost && (
                      <Button size="sm" variant="ghost" onClick={() => { onResync(companyId); onClose(); }} disabled={busy !== null}>
                        Volver a leer todo el historial
                      </Button>
                    )}
                    <button
                      type="button"
                      onClick={() => void remove()}
                      disabled={busy !== null}
                      className="min-h-11 rounded-control px-3 text-xs font-semibold text-danger transition-colors hover:bg-danger-soft disabled:opacity-50 lg:min-h-10"
                    >
                      {busy === "remove" ? "Quitando…" : "Quitar cuenta y borrar sus correos"}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-line px-5 py-3">
            {error && <p id="account-error" role="alert" className="w-full text-sm font-medium text-danger">{error}</p>}
            <Button variant="ghost" onClick={() => void requestClose()} disabled={busy !== null}>Cancelar</Button>
            <Button type="submit" loading={busy === "save"} disabled={state !== "ready" || busy !== null}>Guardar cuenta</Button>
          </div>
        </form>
      </div>
    </div>
  );
}
