"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, Image01Icon } from "@hugeicons/core-free-icons";
import { DateField, Segmented, TimeField, useDialog } from "@/src/components/ui";
import { validateImage, type SocialNetwork } from "@/src/lib/social/rules/image";
import { NETWORK_LABEL, captionLimit, composerBlock, limitOf, scheduleFrom, textFor } from "@/src/lib/social/ui-rules";
import { NetworkIcon } from "./NetworkIcon";
import { api, errorText, formatBytes, type SocialAccount } from "./social-api";
import { useNow } from "./useNow";

type Props = {
  clientId: string;
  accounts: SocialAccount[];
  onClose: () => void;
  /** Se llama al terminar (publicada o programada) para refrescar calendario y espacio. */
  onDone: (message: string) => void;
};

type Picked = { file: File; url: string; width: number; height: number };

const readSize = (url: string) =>
  new Promise<{ width: number; height: number } | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = url;
  });

export function SocialComposer({ clientId, accounts, onClose, onDone }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useDialog(ref, true, onClose);

  const usable = accounts.filter((a) => a.status === "CONNECTED");
  const [picked, setPicked] = useState<Picked | null>(null);
  const [selected, setSelected] = useState<string[]>(usable.map((a) => a.id));
  const [mode, setMode] = useState<"same" | "diff">("same");
  const [text, setText] = useState("");
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<string>("");
  const [when, setWhen] = useState<"now" | "later">("now");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("09:00");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const now = useNow(15_000);

  useEffect(() => () => { if (picked) URL.revokeObjectURL(picked.url); }, [picked]);

  const chosen = useMemo(() => usable.filter((a) => selected.includes(a.id)), [usable, selected]);
  const networks = chosen.map((a) => a.network);
  const scheduledAt = when === "later" ? scheduleFrom(date, time) : null;
  const activeTab = chosen.some((a) => a.id === tab) ? tab : (chosen[0]?.id ?? "");

  // Reglas por red, con la imagen ya elegida: se muestra el motivo antes de subir nada.
  const imageIssue = useMemo(() => {
    if (!picked || chosen.length === 0) return null;
    const r = validateImage({ contentType: picked.file.type, bytes: picked.file.size, width: picked.width, height: picked.height }, [...new Set(networks)] as SocialNetwork[]);
    return r.ok ? null : r.message;
  }, [picked, chosen.length, networks]);

  const block = composerBlock({ hasImage: !!picked && !imageIssue, accountIds: chosen.map((a) => a.id), networks, mode, text, texts, when, scheduledAt, now, busy });
  const shown = imageIssue ?? block;

  async function choose(file: File | undefined) {
    if (!file) return;
    setError(null);
    const url = URL.createObjectURL(file);
    const size = await readSize(url);
    if (!size) {
      URL.revokeObjectURL(url);
      setError("No se pudo leer la imagen. Prueba con otro archivo JPEG o PNG.");
      return;
    }
    setPicked({ file, url, ...size });
  }

  async function submit() {
    if (!picked || block || imageIssue) return;
    setBusy(true);
    setError(null);
    try {
      const ids = chosen.map((a) => a.id);
      const pre = await api<{ mediaId?: string; uploadUrl?: string; headers?: Record<string, string>; code?: string; free?: number; retainedBy?: unknown[] }>("/api/social/media/presign", {
        method: "POST",
        body: JSON.stringify({ clientId, fileName: picked.file.name, contentType: picked.file.type, bytes: picked.file.size, accountIds: ids }),
      });
      if (pre.status === 409 && pre.data.code === "quota") {
        const n = Array.isArray(pre.data.retainedBy) ? pre.data.retainedBy.length : 0;
        setError(`No hay espacio para esta imagen. Quedan ${formatBytes(pre.data.free ?? 0)} libres${n ? ` y ${n} publicaciones aún retienen archivos` : ""}. Termina o cancela alguna para liberar espacio.`);
        return;
      }
      if (!pre.ok || !pre.data.mediaId || !pre.data.uploadUrl) return setError(errorText(pre.data, "No se pudo preparar la subida."));
      let put: Response;
      try {
        put = await fetch(pre.data.uploadUrl, { method: "PUT", headers: pre.data.headers ?? {}, body: picked.file });
      } catch {
        return setError("No se pudo subir la imagen. Revisa tu conexión e inténtalo de nuevo.");
      }
      if (!put.ok) return setError("No se pudo subir la imagen. Inténtalo de nuevo.");
      const conf = await api("/api/social/media/confirm", { method: "POST", body: JSON.stringify({ mediaId: pre.data.mediaId, accountIds: ids }) });
      if (!conf.ok) return setError(errorText(conf.data, "No se pudo confirmar la imagen."));

      const per = chosen.map((a) => ({ accountId: a.id, text: textFor(mode, text, texts, a.id) }));
      const post = await api<{ postId?: string }>("/api/social/posts", {
        method: "POST",
        body: JSON.stringify({
          clientId,
          caption: per[0]?.text ?? text,
          mediaId: pre.data.mediaId,
          accounts: per.map((p) => (mode === "diff" ? { accountId: p.accountId, caption: p.text } : { accountId: p.accountId })),
          ...(scheduledAt ? { scheduledAt: scheduledAt.toISOString() } : {}),
        }),
      });
      if (!post.ok || !post.data.postId) return setError(errorText(post.data, "No se pudo preparar la publicación."));
      if (scheduledAt) return onDone("Publicación programada.");
      const pub = await api<{ status?: string }>(`/api/social/posts/${post.data.postId}/publish`, { method: "POST" });
      if (!pub.ok) return setError(errorText(pub.data, "No se pudo publicar. Revisa el calendario para reintentar."));
      onDone(pub.data.status === "PUBLISHED" ? "Publicada." : "Publicación enviada: revisa el estado de cada cuenta.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-brand-obsidian/35 p-0 sm:items-center sm:p-4">
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="composer-title" className="flex max-h-full w-full flex-col overflow-hidden rounded-t-surface bg-surface-elevated sm:max-w-xl sm:rounded-surface">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id="composer-title" className="text-base font-semibold text-text-primary">Nueva publicación</h2>
          <button type="button" aria-label="Cerrar" onClick={onClose} className="flex size-9 items-center justify-center rounded-full text-text-secondary-strong hover:bg-nav-hover">
            <HugeiconsIcon icon={Cancel01Icon} size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-5 overflow-y-auto px-5 py-5">
          <div>
            <span className="crm-section-label mb-2 block">Imagen</span>
            {picked ? (
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={picked.url} alt="Vista previa de la imagen elegida" className="h-24 w-20 rounded-control object-cover" />
                <div className="min-w-0 text-sm">
                  <p className="truncate font-medium text-text-primary">{picked.file.name}</p>
                  <p className="tabular-nums text-text-secondary">{picked.width}×{picked.height} · {formatBytes(picked.file.size)}</p>
                  <button type="button" onClick={() => { setPicked(null); if (fileRef.current) fileRef.current.value = ""; }} className="mt-1 text-sm font-medium text-action-ink hover:underline">Quitar</button>
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => fileRef.current?.click()} className="flex min-h-28 w-full flex-col items-center justify-center gap-1.5 rounded-surface border border-dashed border-brand-memory bg-surface-app px-4 text-center text-sm text-text-secondary-strong hover:bg-nav-hover">
                <HugeiconsIcon icon={Image01Icon} size={22} aria-hidden="true" />
                <span className="font-medium text-text-primary">Elegir imagen</span>
                <span>JPEG o PNG. Se revisa antes de subir.</span>
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/jpeg,image/png" className="sr-only" aria-label="Archivo de imagen" onChange={(e) => void choose(e.target.files?.[0])} />
            {imageIssue && <p role="alert" className="mt-2 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{imageIssue}</p>}
          </div>

          <div>
            <span className="crm-section-label mb-2 block">Publicar en</span>
            {usable.length === 0 ? (
              <p className="text-sm text-text-secondary-strong">Este cliente no tiene cuentas con acceso vigente. Conecta o reconecta una cuenta primero.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {usable.map((a) => {
                  const on = selected.includes(a.id);
                  return (
                    <button
                      key={a.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setSelected(on ? selected.filter((x) => x !== a.id) : [...selected, a.id])}
                      className={`flex min-h-11 items-center gap-2 rounded-control border px-2.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-focus ${on ? "border-action-primary bg-nav-active/40 text-text-primary" : "border-line text-text-secondary-strong hover:bg-nav-hover"}`}
                    >
                      <NetworkIcon network={a.network} size={26} />
                      <span className="max-w-36 truncate">{a.name}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="crm-section-label">Texto</span>
              <Segmented label="Texto" value={mode} onChange={(v) => setMode(v as "same" | "diff")} options={[{ value: "same", label: "Mismo en todas" }, { value: "diff", label: "Distinto por red" }]} />
            </div>
            {mode === "same" ? (
              <>
                <textarea aria-label="Texto de la publicación" className="crm-input min-h-24" value={text} onChange={(e) => setText(e.target.value)} placeholder="Escribe el texto…" />
                <p className="mt-1 flex justify-between text-xs tabular-nums text-text-secondary"><span>{chosen.length ? `Límite aplicable: ${captionLimit(networks).toLocaleString("es")}` : "Elige al menos una cuenta"}</span><span>{text.length}</span></p>
              </>
            ) : (
              <>
                <div className="mb-2 flex flex-wrap gap-1.5" role="tablist" aria-label="Texto por red">
                  {chosen.map((a) => (
                    <button key={a.id} type="button" role="tab" aria-selected={a.id === activeTab} onClick={() => setTab(a.id)} className={`flex min-h-9 items-center gap-1.5 rounded-control border px-2 text-sm ${a.id === activeTab ? "border-transparent bg-nav-active text-action-ink" : "border-line text-text-secondary-strong"}`}>
                      <NetworkIcon network={a.network} size={18} />{a.name}
                    </button>
                  ))}
                </div>
                {chosen.filter((a) => a.id === activeTab).map((a) => (
                  <div key={a.id}>
                    <textarea aria-label={`Texto para ${a.name}`} className="crm-input min-h-24" value={texts[a.id] ?? ""} onChange={(e) => setTexts({ ...texts, [a.id]: e.target.value })} placeholder={`Texto para ${NETWORK_LABEL[a.network] ?? "esta red"}…`} />
                    <p className="mt-1 flex justify-between text-xs tabular-nums text-text-secondary"><span>Límite de {NETWORK_LABEL[a.network]}: {limitOf(a.network).toLocaleString("es")}</span><span>{(texts[a.id] ?? "").length}</span></p>
                  </div>
                ))}
              </>
            )}
          </div>

          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="crm-section-label">Cuándo</span>
              <Segmented label="Cuándo publicar" value={when} onChange={(v) => setWhen(v as "now" | "later")} options={[{ value: "now", label: "Ahora" }, { value: "later", label: "Programar" }]} />
            </div>
            {when === "later" && (
              <div className="flex flex-wrap items-end gap-3">
                <div className="min-w-44 flex-1"><DateField label="Fecha de publicación" value={date} onChange={setDate} /></div>
                <div className="min-w-32"><TimeField label="Hora de publicación" value={time} onChange={setTime} /></div>
                <p className="pb-2 text-xs text-text-secondary">Hora de Cancún (UTC−5)</p>
              </div>
            )}
          </div>

          {error && <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3.5">
          <p role="status" className="min-w-0 flex-1 text-xs text-text-secondary-strong">{shown ?? (when === "later" ? "Se publicará solo a esa hora." : `Se publica ahora en ${chosen.length} ${chosen.length === 1 ? "cuenta" : "cuentas"}, una a una.`)}</p>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="crm-btn-ghost">Cancelar</button>
            <button type="button" onClick={() => void submit()} disabled={!!shown} className="crm-btn-primary disabled:cursor-not-allowed disabled:opacity-40">{busy ? "Publicando…" : when === "later" ? "Programar" : "Publicar ahora"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
