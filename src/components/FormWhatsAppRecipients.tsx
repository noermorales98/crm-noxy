"use client";

import { useEffect, useState } from "react";
import { Button } from "@/src/components/ui";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon, Delete01Icon } from "@hugeicons/core-free-icons";
import { useToast } from "@/src/context/ToastContext";
import { useConfirm } from "@/src/context/ConfirmContext";
import { input as inputCls } from "@/src/lib/crm-ui";

type Recipient = { id: string; label: string | null; phone: string; apiKey: string };

/**
 * Números extra que reciben el aviso de un registro. `bare` lo pinta sin tarjeta ni título (va dentro de un bloque
 * de Ajustes); `onCount` informa cuántos hay para el resumen del bloque.
 */
export default function FormWhatsAppRecipients({ formId, bare = false, onCount }: { formId: string; bare?: boolean; onCount?: (n: number) => void }) {
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const [adding, setAdding] = useState(false);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ label: "", phone: "", apiKey: "" });

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/forms/${formId}/whatsapp-recipients`);
      if (res.ok) {
        const list = await res.json();
        setRecipients(list);
        onCount?.(list.length);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formId]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.phone.trim() || !form.apiKey.trim()) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/forms/${formId}/whatsapp-recipients`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (res.ok) {
        setForm({ label: "", phone: "", apiKey: "" });
        setAdding(false);
        addToast("Número agregado", "success");
        load();
      } else {
        const data = await res.json().catch(() => ({}));
        addToast(data.error || "No se pudo agregar", "error");
      }
    } catch {
      addToast("Error de conexión", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const who = recipients.find((r) => r.id === id);
    const ok = await confirm({ title: "Quitar número", description: `¿Dejar de avisar a ${who?.label || who?.phone || "este número"}?`, confirmText: "Quitar", variant: "danger" });
    if (!ok) return;
    const res = await fetch(`/api/forms/${formId}/whatsapp-recipients/${id}`, { method: "DELETE" });
    if (res.ok) {
      setRecipients((prev) => {
        const next = prev.filter((r) => r.id !== id);
        onCount?.(next.length);
        return next;
      });
      addToast("Número eliminado", "success");
    } else {
      addToast("No se pudo eliminar", "error");
    }
  };

  const body = (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-text-secondary">Cuando alguien se registra te llega un aviso. Estos números también lo reciben (vía CallMeBot).</p>
      {loading ? (
        <p className="text-xs text-text-secondary">Cargando…</p>
      ) : recipients.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-control border border-line">
          {recipients.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 py-1 pl-3 pr-1">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-text-primary">{r.label || "Sin nombre"}</p>
                <p className="truncate text-xs text-text-secondary">{r.phone}</p>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(r.id)}
                className="flex size-11 shrink-0 items-center justify-center rounded-control text-text-secondary hover:bg-danger-soft hover:text-danger lg:size-10"
                title="Quitar"
                aria-label={`Quitar ${r.label || r.phone}`}
              >
                <HugeiconsIcon icon={Delete01Icon} size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}

      {adding ? (
        <form onSubmit={handleAdd} className="flex flex-col gap-2 rounded-control border border-line p-3">
          <label htmlFor={`wa-label-${formId}`} className="sr-only">Nombre</label>
          <input id={`wa-label-${formId}`} className={`${inputCls} max-sm:text-base`} placeholder="Nombre (ej. Ana)" value={form.label} onChange={(e) => setForm((f) => ({ ...f, label: e.target.value }))} />
          <label htmlFor={`wa-phone-${formId}`} className="sr-only">Teléfono con lada</label>
          <input id={`wa-phone-${formId}`} type="tel" inputMode="tel" className={`${inputCls} max-sm:text-base`} placeholder="Teléfono con lada (ej. +5219981234567)" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
          <label htmlFor={`wa-key-${formId}`} className="sr-only">API key de CallMeBot</label>
          <input id={`wa-key-${formId}`} autoComplete="off" className={`${inputCls} max-sm:text-base`} placeholder="API key de CallMeBot" value={form.apiKey} onChange={(e) => setForm((f) => ({ ...f, apiKey: e.target.value }))} />
          {/* Enlace en línea dentro de una frase: exento del tamaño mínimo de toque. */}
          <p className="text-xs text-text-secondary" data-check-ignore-tap>
            La API key llega al enviar &quot;I allow callmebot to send me messages&quot; al número de{" "}
            <a href="https://www.callmebot.com/" target="_blank" rel="noreferrer" className="text-action-ink hover:underline">CallMeBot</a>.
          </p>
          <div className="flex gap-2">
            <button type="button" onClick={() => setAdding(false)} className="min-h-11 flex-1 rounded-control px-3 text-sm font-medium text-text-secondary-strong hover:bg-nav-hover sm:flex-none lg:min-h-10">Cancelar</button>
            <Button type="submit" disabled={saving || !form.phone.trim() || !form.apiKey.trim()} className="flex-1 sm:flex-none">
              {saving ? "Agregando…" : "Agregar"}
            </Button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="-mx-2 inline-flex min-h-11 items-center gap-1.5 self-start rounded-control px-2 text-sm font-semibold text-action-ink hover:bg-nav-hover lg:min-h-10">
          <HugeiconsIcon icon={Add01Icon} size={14} />
          Agregar número
        </button>
      )}
    </div>
  );

  if (bare) return body;
  return (
    <section className="overflow-hidden rounded-surface border border-line bg-surface-elevated">
      <div className="border-b border-line px-4 py-4 sm:px-6">
        <h2 className="text-sm font-semibold text-text-primary">Avisos por WhatsApp</h2>
      </div>
      <div className="p-4 sm:p-6">{body}</div>
    </section>
  );
}
