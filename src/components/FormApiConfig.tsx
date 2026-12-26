"use client";

import { useState, useEffect } from "react";
import { Copy01Icon, RefreshIcon, CheckmarkCircle01Icon, CodeIcon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { useToast } from "@/src/context/ToastContext";
import { Switch } from "@/src/components/ui";
import { useConfirm } from "@/src/context/ConfirmContext";

interface ApiConfig {
  id: string | null;
  formId: string;
  isEnabled: boolean;
  isPublic: boolean;
  apiToken: string | null;
}

interface FormApiConfigProps {
  formId: string;
}

export default function FormApiConfig({ formId }: FormApiConfigProps) {
  const { addToast } = useToast();
  const { confirm } = useConfirm();
  const [config, setConfig] = useState<ApiConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  // Qué se copió por última vez («token», «url», «ejemplo»), para marcar solo ese botón.
  const [copied, setCopied] = useState<string | null>(null);

  const apiUrl = typeof window !== "undefined" 
    ? `${window.location.origin}/api/forms/${formId}/leads`
    : "";

  useEffect(() => {
    fetchConfig();
  }, [formId]);

  const fetchConfig = async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/forms/${formId}/api-config`);
      if (res.ok) {
        const data = await res.json();
        setConfig(data.data);
      }
    } catch (error) {
      console.error("Error fetching API config:", error);
      addToast("Error al cargar la configuración", "error");
    } finally {
      setLoading(false);
    }
  };

  const saveConfig = async (updates: Partial<ApiConfig>) => {
    try {
      setSaving(true);
      const res = await fetch(`/api/forms/${formId}/api-config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates),
      });

      if (res.ok) {
        const data = await res.json();
        setConfig(data.data);
        addToast("Configuración guardada exitosamente", "success");
      } else {
        throw new Error("Error al guardar");
      }
    } catch (error) {
      console.error("Error saving config:", error);
      addToast("Error al guardar la configuración", "error");
    } finally {
      setSaving(false);
    }
  };

  const regenerateToken = async () => {
    const ok = await confirm({
      title: "Regenerar token",
      description: "El token actual dejará de funcionar y las integraciones que lo usan fallarán hasta que pongas el nuevo.",
      confirmText: "Regenerar",
      variant: "danger",
    });
    if (!ok) return;
    try {
      setRegenerating(true);
      const res = await fetch(`/api/forms/${formId}/api-config`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regenerateToken: true }),
      });

      if (res.ok) {
        const data = await res.json();
        setConfig(data.data);
        addToast("Token regenerado exitosamente", "success");
      } else {
        throw new Error("Error al regenerar token");
      }
    } catch (error) {
      console.error("Error regenerating token:", error);
      addToast("Error al regenerar el token", "error");
    } finally {
      setRegenerating(false);
    }
  };

  const copyToClipboard = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 2000);
    } catch (error) {
      addToast("Error al copiar", "error");
    }
  };

  if (loading) {
    return <p className="mx-auto max-w-2xl py-8 text-center text-sm text-text-secondary">Cargando configuración…</p>;
  }

  if (!config) {
    return <p className="mx-auto max-w-2xl py-8 text-center text-sm text-text-secondary">No se pudo cargar la configuración.</p>;
  }

  const example = config.isPublic
    ? `curl "${apiUrl}?page=1&limit=50"`
    : `curl "${apiUrl}?page=1&limit=50" \\\n  -H "Authorization: Bearer ${config.apiToken}"`;
  const copyButton = (text: string, what: string, label: string) => (
    <button
      type="button"
      onClick={() => copyToClipboard(text, what)}
      className={`flex min-h-11 shrink-0 items-center gap-1.5 rounded-control border px-3 text-sm font-semibold lg:min-h-10 ${copied === what ? "border-green-200 bg-green-50 text-green-700" : "border-line text-text-primary hover:bg-surface-sidebar"}`}
    >
      <HugeiconsIcon icon={copied === what ? CheckmarkCircle01Icon : Copy01Icon} size={14} aria-hidden="true" />
      {copied === what ? "¡Copiado!" : label}
    </button>
  );

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-2">
      <div className="mb-2">
        <h2 className="text-base font-semibold text-text-primary">API de leads</h2>
        <p className="text-sm text-text-secondary">Para que otro sistema lea los leads de este formulario.</p>
      </div>

      <div className="flex items-center justify-between gap-3 rounded-surface border border-line bg-surface-elevated px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-text-primary">API activa</p>
          <p className="text-xs text-text-secondary">{config.isEnabled ? "Se puede consultar desde la URL de abajo." : "Apagada: nadie puede leer los leads por la API."}</p>
        </div>
        <Switch checked={config.isEnabled} onChange={(next) => saveConfig({ ...config, isEnabled: next })} label="Activar la API del formulario" disabled={saving} />
      </div>

      {config.isEnabled && (
        <>
          <div className="flex items-center justify-between gap-3 rounded-surface border border-line bg-surface-elevated px-4 py-3 sm:px-5">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-text-primary">Sin contraseña</p>
              <p className="text-xs text-text-secondary">
                {config.isPublic ? "Cualquiera con la URL puede leer los leads." : "Se pide el token de abajo (recomendado)."}
              </p>
            </div>
            <Switch checked={config.isPublic} onChange={(next) => saveConfig({ ...config, isPublic: next })} label="Acceso sin token" disabled={saving} />
          </div>

          <section className="flex flex-col gap-4 rounded-surface border border-line bg-surface-elevated px-4 py-4 sm:px-5">
            <div className="flex flex-col gap-1.5">
              <p className="text-xs font-semibold text-text-secondary">URL</p>
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-control border border-line bg-surface-sidebar px-3 py-2.5 font-mono text-xs text-text-secondary">{apiUrl}</code>
                {copyButton(apiUrl, "url", "Copiar")}
              </div>
            </div>

            {!config.isPublic && config.apiToken && (
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-text-secondary">Token <span className="font-normal">(no lo compartas)</span></p>
                  <button
                    type="button"
                    onClick={regenerateToken}
                    disabled={regenerating}
                    className="-my-2 flex min-h-11 items-center gap-1.5 rounded-control px-2 text-sm font-semibold text-text-secondary-strong hover:bg-nav-hover hover:text-text-primary disabled:opacity-50 lg:min-h-8"
                  >
                    <HugeiconsIcon icon={RefreshIcon} size={14} aria-hidden="true" />
                    {regenerating ? "Regenerando…" : "Regenerar"}
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded-control border border-line bg-surface-sidebar px-3 py-2.5 font-mono text-xs text-text-secondary">{config.apiToken}</code>
                  {copyButton(config.apiToken, "token", "Copiar")}
                </div>
              </div>
            )}
          </section>

          <details className="group rounded-surface border border-line bg-surface-elevated">
            <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-2 sm:px-5 [&::-webkit-details-marker]:hidden">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-text-primary">Ejemplo de uso</span>
                <span className="block text-xs text-text-secondary">Petición GET y parámetros</span>
              </span>
              <HugeiconsIcon icon={CodeIcon} size={16} className="shrink-0 text-text-secondary" aria-hidden="true" />
            </summary>
            <div className="flex flex-col gap-3 border-t border-line px-4 py-4 sm:px-5">
              <pre className="overflow-x-auto rounded-control border border-line bg-surface-sidebar p-3 font-mono text-xs text-text-secondary">{example}</pre>
              <div className="flex items-start justify-between gap-3">
                <ul className="flex flex-col gap-1 text-xs text-text-secondary">
                  <li><code className="font-mono text-text-primary">page</code>: página (1 por defecto)</li>
                  <li><code className="font-mono text-text-primary">limit</code>: leads por página (50 por defecto, 100 máximo)</li>
                </ul>
                {copyButton(example, "ejemplo", "Copiar")}
              </div>
            </div>
          </details>
        </>
      )}
    </div>
  );
}
