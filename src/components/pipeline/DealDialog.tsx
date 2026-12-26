"use client";

import { useEffect, useId, useState } from "react";
import FormError from "@/src/components/vault/FormError";
import { Button, DateField, Dialog } from "@/src/components/ui";
import { useConfirm } from "@/src/context/ConfirmContext";
import type { CreatePrefill } from "@/src/hooks/useCreateIntent";
import { input as inputCls, selectInline } from "@/src/lib/crm-ui";
import { changedFields, vaultRequest } from "@/src/lib/vault-ui";

export type DealPipeline = { id: string; name: string; stages: { id: string; name: string }[] };

const SOURCES = [
  ["WHATSAPP", "WhatsApp"],
  ["REFERIDO", "Referido"],
  ["LINKEDIN", "LinkedIn"],
  ["VISITA", "Visita"],
  ["EMAIL_FRIO", "Email frío"],
  ["FORMULARIO", "Formulario"],
  ["INSTAGRAM", "Instagram"],
  ["TIKTOK", "TikTok"],
  ["FACEBOOK", "Facebook"],
  ["OTRO", "Otro"],
];
const LABEL = "text-sm font-semibold text-text-primary";

type DealDialogProps = {
  /** El tablero ya los tiene; sin ellos, la ventana los carga. */
  pipelines?: DealPipeline[];
  defaultStageId?: string;
  prefill?: CreatePrefill;
  onClose: () => void;
  onSaved: (deal: { id: string }) => void;
};

/** Crear un deal, desde el tablero o desde el buscador. */
export default function DealDialog({ pipelines: given, defaultStageId, prefill, onClose, onSaved }: DealDialogProps) {
  const id = useId();
  const { confirm } = useConfirm();
  const [loaded, setLoaded] = useState<DealPipeline[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const pipelines = given ?? loaded;
  const [initial] = useState(() => ({ title: prefill?.title ?? "", value: "", currency: "USD", stageId: defaultStageId ?? "", source: "", followUpAt: "" }));
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState<{ title?: string; value?: string }>({});

  const needsLoad = !given;
  useEffect(() => {
    if (!needsLoad) return;
    let cancelled = false;
    void vaultRequest<DealPipeline[]>("cargar las etapas", "/api/pipelines?slim=true").then((result) => {
      if (cancelled) return;
      if (result.ok && Array.isArray(result.data)) setLoaded(result.data);
      else setLoadError(result.ok ? "No se pudieron cargar las etapas." : result.error);
    });
    return () => {
      cancelled = true;
    };
  }, [needsLoad, attempt]);

  const withStages = (pipelines ?? []).filter((pipeline) => pipeline.stages.length > 0);
  const stageId = form.stageId || withStages[0]?.stages[0].id || "";
  const set = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));

  async function close() {
    const dirty = Object.keys(changedFields(initial, form)).length > 0;
    if (dirty && !(await confirm({ title: "¿Descartar lo escrito?", description: "El deal no se ha creado.", confirmText: "Descartar", cancelText: "Seguir editando", variant: "warning" }))) return;
    onClose();
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving) return;
    const value = form.value.trim() ? Number(form.value) : 0;
    const problems = { title: form.title.trim() ? undefined : "Escribe el nombre del deal.", value: Number.isFinite(value) && value >= 0 ? undefined : "Escribe una cantidad de cero o más." };
    setFieldError(problems);
    if (problems.title || problems.value) return document.getElementById(`${id}-${problems.title ? "title" : "value"}`)?.focus();
    if (!stageId) return setError("Falta la etapa. Espera a que carguen o créalas en Pipeline.");
    setError("");
    setSaving(true);
    const result = await vaultRequest<{ id: string }>("crear el deal", "/api/deals", "POST", { title: form.title.trim(), value, currency: form.currency, stageId, source: form.source || null, followUpAt: form.followUpAt || null });
    setSaving(false);
    if (!result.ok) return setError(result.error);
    onSaved(result.data);
  }

  return (
    <Dialog
      title="Nuevo deal"
      busy={saving}
      onClose={() => void close()}
      footer={
        <>
          <Button variant="ghost" disabled={saving} onClick={() => void close()}>Cancelar</Button>
          <Button type="submit" form={`${id}-form`} loading={saving}>Crear deal</Button>
        </>
      }
    >
      <form id={`${id}-form`} onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-title`} className={LABEL}>Nombre</label>
          <input
            id={`${id}-title`}
            value={form.title}
            maxLength={190}
            autoComplete="off"
            placeholder="Ej. Branding para Acme"
            aria-invalid={fieldError.title ? true : undefined}
            aria-describedby={fieldError.title ? `${id}-title-error` : undefined}
            onChange={(event) => {
              set("title", event.target.value);
              setFieldError((current) => ({ ...current, title: undefined }));
            }}
            className={inputCls}
          />
          {fieldError.title && <p id={`${id}-title-error`} role="alert" className="text-sm text-danger">{fieldError.title}</p>}
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-value`} className={LABEL}>Valor (opcional)</label>
          <div className="flex gap-2">
            <select aria-label="Moneda" value={form.currency} onChange={(event) => set("currency", event.target.value)} className={`${selectInline} shrink-0`}>
              <option value="USD">USD</option>
              <option value="MXN">MXN</option>
            </select>
            <input
              id={`${id}-value`}
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              placeholder="0"
              value={form.value}
              aria-invalid={fieldError.value ? true : undefined}
              aria-describedby={fieldError.value ? `${id}-value-error` : undefined}
              onChange={(event) => {
                set("value", event.target.value);
                setFieldError((current) => ({ ...current, value: undefined }));
              }}
              className={`${inputCls} min-w-0 flex-1`}
            />
          </div>
          {fieldError.value && <p id={`${id}-value-error`} role="alert" className="text-sm text-danger">{fieldError.value}</p>}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor={`${id}-stage`} className={LABEL}>Etapa</label>
            <select id={`${id}-stage`} value={stageId} disabled={!stageId} onChange={(event) => set("stageId", event.target.value)} className={inputCls}>
              {!stageId && <option value="">{pipelines ? "Sin etapas" : loadError ? "No cargaron" : "Cargando…"}</option>}
              {withStages.length > 1
                ? withStages.map((pipeline) => (
                    <optgroup key={pipeline.id} label={pipeline.name}>
                      {pipeline.stages.map((stage) => <option key={stage.id} value={stage.id}>{stage.name}</option>)}
                    </optgroup>
                  ))
                : withStages[0]?.stages.map((stage) => <option key={stage.id} value={stage.id}>{stage.name}</option>)}
            </select>
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor={`${id}-source`} className={LABEL}>Fuente</label>
            <select id={`${id}-source`} value={form.source} onChange={(event) => set("source", event.target.value)} className={inputCls}>
              <option value="">Sin fuente</option>
              {SOURCES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
        </div>
        {loadError && !pipelines && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-warning-soft px-3 py-2 text-sm text-warning">
            <span>{loadError}</span>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setLoadError("");
                setAttempt((count) => count + 1);
              }}
            >
              Reintentar
            </Button>
          </div>
        )}
        {pipelines && !stageId && <p role="status" className="text-sm text-warning">Aún no hay etapas. Crea una categoría en Pipeline para añadir deals.</p>}

        <div className="flex flex-col gap-1.5">
          <span className={LABEL}>Seguimiento (opcional)</span>
          <DateField value={form.followUpAt} onChange={(day) => set("followUpAt", day)} label="Seguimiento" placeholder="Sin fecha" />
        </div>
        <FormError>{error}</FormError>
      </form>
    </Dialog>
  );
}
