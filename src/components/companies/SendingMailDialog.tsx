"use client";

import { useEffect, useId, useState } from "react";
import FormError from "@/src/components/vault/FormError";
import { Button, Dialog, ErrorState, Skeleton } from "@/src/components/ui";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useToast } from "@/src/context/ToastContext";
import { input as inputCls } from "@/src/lib/crm-ui";
import { vaultRequest } from "@/src/lib/vault-ui";
import type { CompanyRow } from "./CompanyDialog";

type Saved = { smtpHost: string | null; smtpPort: number | null; smtpUser: string | null; smtpFromEmail: string | null; smtpSecure: boolean | null };
type Form = { smtpHost: string; smtpPort: string; smtpUser: string; smtpPass: string; smtpFromEmail: string; smtpSecure: boolean };

const LABEL = "text-sm font-semibold text-text-primary";
const toForm = (data: Saved): Form => ({ smtpHost: data.smtpHost ?? "", smtpPort: data.smtpPort ? String(data.smtpPort) : "", smtpUser: data.smtpUser ?? "", smtpPass: "", smtpFromEmail: data.smtpFromEmail ?? "", smtpSecure: data.smtpSecure ?? true });

/** Servidor con el que esta empresa envía correos. El formulario no aparece hasta tener SUS datos, nunca los de otra. */
export default function SendingMailDialog({ company, onClose, onSaved }: { company: CompanyRow; onClose: () => void; onSaved: (smtpHost: string | null) => void }) {
  const id = useId();
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const [initial, setInitial] = useState<Form | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testEmail, setTestEmail] = useState("");
  const [error, setError] = useState("");
  const [testError, setTestError] = useState("");

  useEffect(() => {
    let cancelled = false;
    void vaultRequest<Saved>("cargar el correo de envío", `/api/companies/${company.id}/smtp`).then((result) => {
      if (cancelled) return;
      if (!result.ok) return setLoadError(result.error);
      setInitial(toForm(result.data));
      setForm(toForm(result.data));
    });
    return () => {
      cancelled = true;
    };
  }, [company.id, attempt]);

  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((current) => current && { ...current, [key]: value });

  async function close() {
    if (JSON.stringify(form) !== JSON.stringify(initial) && !(await confirm({ title: "¿Descartar los cambios?", description: "La configuración de este correo no se ha guardado.", confirmText: "Descartar", cancelText: "Seguir editando", variant: "warning" }))) return;
    onClose();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!form || saving || testing) return;
    setError("");
    if (!form.smtpHost.trim() || !form.smtpPort.trim() || !form.smtpUser.trim()) return setError("Faltan datos: servidor, puerto y usuario son necesarios.");
    setSaving(true);
    const result = await vaultRequest<{ company: { smtpHost: string | null } }>("guardar el correo de envío", `/api/companies/${company.id}/smtp`, "PATCH", form);
    setSaving(false);
    if (!result.ok) return setError(result.error);
    onSaved(result.data.company.smtpHost);
  }

  async function test() {
    if (!form || saving || testing) return;
    setTestError("");
    if (!testEmail.trim()) return setTestError("Escribe a qué correo mandar la prueba.");
    setTesting(true);
    const result = await vaultRequest<unknown>("enviar la prueba", `/api/companies/${company.id}/smtp/test`, "POST", { ...form, testEmail: testEmail.trim() });
    setTesting(false);
    const reason = !result.ok && (result.data as { error?: unknown } | null)?.error;
    if (result.ok) addToast("Prueba enviada. Revisa la bandeja de ese correo.", "success");
    else setTestError(typeof reason === "string" ? reason : result.error);
  }

  const field = (key: "smtpHost" | "smtpPort" | "smtpUser" | "smtpPass" | "smtpFromEmail", label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}, help?: string) => (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={`${id}-${key}`} className={LABEL}>{label}</label>
      <input id={`${id}-${key}`} value={form?.[key] ?? ""} onChange={(event) => set(key, event.target.value)} autoCapitalize="none" autoComplete="off" aria-describedby={help ? `${id}-${key}-help` : undefined} className={inputCls} {...props} />
      {help && <p id={`${id}-${key}-help`} className="text-xs text-text-secondary">{help}</p>}
    </div>
  );

  return (
    <Dialog
      title={`Correo de envío de ${company.name}`}
      busy={saving || testing}
      onClose={() => void close()}
      footer={
        form && (
          <>
            <Button variant="ghost" disabled={saving || testing} onClick={() => void close()}>Cancelar</Button>
            <Button type="submit" form={`${id}-form`} loading={saving} disabled={testing}>Guardar</Button>
          </>
        )
      }
    >
      {loadError ? (
        <ErrorState title={loadError} onRetry={() => { setLoadError(""); setAttempt((current) => current + 1); }} />
      ) : !form ? (
        <Skeleton shape="rows" count={4} label="Cargando el correo de envío" />
      ) : (
        <form id={`${id}-form`} onSubmit={submit} noValidate className="flex flex-col gap-4">
          <p className="text-sm text-text-secondary">Los correos de esta empresa salen con esta cuenta. Estos datos (SMTP) los da tu proveedor de correo.</p>
          <div className="grid grid-cols-[1fr_6rem] gap-3">
            {field("smtpHost", "Servidor", { placeholder: "smtp.gmail.com" })}
            {field("smtpPort", "Puerto", { inputMode: "numeric", placeholder: "465" })}
          </div>
          {field("smtpUser", "Usuario", { placeholder: "hola@tuempresa.com" })}
          {field("smtpPass", "Contraseña", { type: "password", autoComplete: "new-password" }, "Déjala vacía para conservar la que ya está guardada.")}
          {field("smtpFromEmail", "Correo que verá quien lo reciba (opcional)", { type: "email", placeholder: "hola@tuempresa.com" }, "Si lo dejas vacío, se usa el usuario.")}
          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm font-medium text-text-primary">
            <input type="checkbox" role="switch" className="min-h-0! min-w-0!" checked={form.smtpSecure} onChange={(event) => set("smtpSecure", event.target.checked)} />
            Usar conexión segura (SSL/TLS)
          </label>
          <div className="flex flex-col gap-1.5 border-t border-line pt-4">
            <label htmlFor={`${id}-test`} className={LABEL}>Enviar una prueba a</label>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input id={`${id}-test`} type="email" value={testEmail} onChange={(event) => setTestEmail(event.target.value)} placeholder="tucorreo@ejemplo.com" className={inputCls} />
              <Button variant="outline" loading={testing} disabled={saving} onClick={() => void test()}>Enviar prueba</Button>
            </div>
            <FormError>{testError}</FormError>
          </div>
          <FormError>{error}</FormError>
        </form>
      )}
    </Dialog>
  );
}
