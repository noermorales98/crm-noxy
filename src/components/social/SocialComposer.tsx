"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon, ArrowRight01Icon, Cancel01Icon, Image01Icon } from "@hugeicons/core-free-icons";
import { DateField, Segmented, TimeField, useDialog } from "@/src/components/ui";
import { formatKindOf, validateFormat, type FormatFile, type FormatNetwork } from "@/src/lib/social/rules/format";
import { KIND_LABEL, MAX_FILES, NETWORK_LABEL, acceptFor, allowsMany, captionLimit, composerBlock, filesBlock, limitOf, moveItem, pickableAccounts, scheduleFrom, textFor, type UiKind } from "@/src/lib/social/ui-rules";
import { NetworkIcon } from "./NetworkIcon";
import { SocialErrorNotice } from "./SocialErrorNotice";
import { api, formatBytes, readVideoMeta, toUiError, uploadWithProgress, type SocialAccount, type UiError } from "./social-api";
import { useNow } from "./useNow";

type Props = {
  clientId: string;
  accounts: SocialAccount[];
  onClose: () => void;
  /** Se llama al terminar (publicada, programada o enviada a procesar) para refrescar calendario y espacio. */
  onDone: (message: string) => void;
  /** Al publicar desde una pieza del calendario: su texto, su tipo y su id (la publicación queda vinculada a ella). */
  initial?: { text?: string; contentItemId?: string; kind?: UiKind };
};

type Picked = { id: string; file: File; url: string; video: boolean; width: number; height: number; durationSec?: number };

const readImageSize = (url: string) =>
  new Promise<{ width: number; height: number } | null>((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = url;
  });

const PICK_HELP: Record<UiKind, string> = {
  POST: "JPEG o PNG. Hasta 10 imágenes forman un carrusel.",
  REEL: "Video MP4 o MOV. Se revisa antes de subir.",
  STORY: "Imagen JPEG o video MP4 o MOV. Se revisa antes de subir.",
};

export function SocialComposer({ clientId, accounts, onClose, onDone, initial }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  useDialog(ref, true, onClose);

  const usable = pickableAccounts(accounts);
  const [kind, setKind] = useState<UiKind>(initial?.kind ?? "POST");
  const [picked, setPicked] = useState<Picked[]>([]);
  const [selected, setSelected] = useState<string[]>(usable.map((a) => a.id));
  const [mode, setMode] = useState<"same" | "diff">("same");
  const [text, setText] = useState(initial?.text ?? "");
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<string>("");
  const [when, setWhen] = useState<"now" | "later">("now");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("09:00");
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<string | null>(null);
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [error, setError] = useState<UiError | null>(null);
  const [readIssue, setReadIssue] = useState<string | null>(null);
  const now = useNow(15_000);

  // Libera las vistas previas al cerrar la ventana (no en cada cambio: cambiar de imagen no debe invalidar las demás).
  const urls = useRef<string[]>([]);
  useEffect(() => { urls.current = picked.map((p) => p.url); }, [picked]);
  useEffect(() => () => { for (const u of urls.current) URL.revokeObjectURL(u); }, []);

  const chosen = useMemo(() => usable.filter((a) => selected.includes(a.id)), [usable, selected]);
  const networks = chosen.map((a) => a.network);
  const scheduledAt = when === "later" ? scheduleFrom(date, time) : null;
  const activeTab = chosen.some((a) => a.id === tab) ? tab : (chosen[0]?.id ?? "");

  // Reglas por red con los archivos ya elegidos: el motivo se ve antes de subir nada.
  const fileIssue = useMemo(() => {
    if (picked.length === 0) return null;
    const count = filesBlock(kind, picked.length);
    if (count) return count;
    if (chosen.length === 0) return null;
    const files: FormatFile[] = picked.map((p) => ({ contentType: p.file.type, bytes: p.file.size, width: p.width, height: p.height, durationSec: p.durationSec }));
    const v = validateFormat(formatKindOf(kind, files.length), files, [...new Set(networks)] as FormatNetwork[]);
    for (const [net, c] of Object.entries(v.byNetwork)) if (c && !c.ok) return `${NETWORK_LABEL[net] ?? net}: ${c.message}`;
    return null;
  }, [picked, kind, chosen.length, networks]);

  const issue = readIssue ?? fileIssue;
  const block = composerBlock({ hasImage: picked.length > 0 && !issue, kind, accountIds: chosen.map((a) => a.id), networks, mode, text, texts, when, scheduledAt, now, busy });
  const shown = issue ?? block;

  function clearPicked() {
    setPicked([]);
    setReadIssue(null);
    if (fileRef.current) fileRef.current.value = "";
  }
  function changeKind(next: UiKind) {
    if (next === kind) return;
    setKind(next);
    clearPicked(); // los archivos de un tipo no sirven para otro
    setError(null);
  }

  async function choose(list: FileList | null) {
    if (!list || list.length === 0) return;
    setError(null);
    setReadIssue(null);
    const room = allowsMany(kind) ? MAX_FILES - picked.length : 1;
    const files = Array.from(list).slice(0, Math.max(room, 0) || 1);
    const next: Picked[] = [];
    for (const file of files) {
      const url = URL.createObjectURL(file);
      const video = file.type.startsWith("video/");
      if (video) {
        const meta = await readVideoMeta(url);
        if (!meta) { URL.revokeObjectURL(url); setReadIssue("No se pudo leer el video. Prueba con otro archivo MP4."); continue; }
        next.push({ id: crypto.randomUUID(), file, url, video: true, ...meta });
      } else {
        const size = await readImageSize(url);
        if (!size) { URL.revokeObjectURL(url); setReadIssue("No se pudo leer la imagen. Prueba con otro archivo JPEG o PNG."); continue; }
        next.push({ id: crypto.randomUUID(), file, url, video: false, ...size });
      }
    }
    if (next.length === 0) return;
    if (allowsMany(kind)) setPicked((cur) => [...cur, ...next]);
    else {
      for (const p of picked) URL.revokeObjectURL(p.url);
      setPicked(next.slice(0, 1));
    }
    if (fileRef.current) fileRef.current.value = "";
  }
  function remove(id: string) {
    setPicked((cur) => {
      const gone = cur.find((p) => p.id === id);
      if (gone) URL.revokeObjectURL(gone.url);
      return cur.filter((p) => p.id !== id);
    });
  }

  /** Quita lo que ya se subió si algo falla a mitad: nada queda ocupando espacio. */
  async function discard(ids: string[]) {
    await Promise.all(ids.map((id) => api(`/api/social/media/${id}`, { method: "DELETE" })));
  }

  async function submit() {
    if (picked.length === 0 || block || issue) return;
    setBusy(true);
    setError(null);
    const uploaded: string[] = [];
    const fail = async (e: UiError) => { await discard(uploaded); setError(e); };
    try {
      const ids = chosen.map((a) => a.id);
      const postKind = kind;
      // Revisión conjunta antes de subir nada: si un archivo no cumple, se dice cuál.
      setStage("Revisando los archivos…");
      const pre = await api<{ code?: string; message?: string; fileIndex?: number | null }>("/api/social/media/precheck", {
        method: "POST",
        body: JSON.stringify({ clientId, accountIds: ids, postKind, files: picked.map((p) => ({ contentType: p.file.type, bytes: p.file.size, width: p.width, height: p.height, ...(p.durationSec ? { durationSec: p.durationSec } : {}) })) }),
      });
      if (!pre.ok) return await fail(toUiError("Revisar los archivos", pre));

      for (let n = 0; n < picked.length; n++) {
        const p = picked[n];
        const label = picked.length > 1 ? `archivo ${n + 1} de ${picked.length}` : "archivo";
        setStage(`Subiendo ${label}…`);
        const ps = await api<{ mediaId?: string; uploadUrl?: string; headers?: Record<string, string>; code?: string; free?: number; retainedBy?: unknown[] }>("/api/social/media/presign", {
          method: "POST",
          body: JSON.stringify({ clientId, fileName: p.file.name, contentType: p.file.type, bytes: p.file.size, accountIds: ids, postKind, width: p.width, height: p.height, ...(p.durationSec ? { durationSec: p.durationSec } : {}) }),
        });
        if (ps.status === 409 && ps.data.code === "quota") {
          const held = Array.isArray(ps.data.retainedBy) ? ps.data.retainedBy.length : 0;
          return await fail({ context: "Subir el archivo", status: 409, code: "quota", detail: `Quedan ${formatBytes(ps.data.free ?? 0)} libres${held ? ` y ${held} publicaciones aún retienen archivos` : ""}.` });
        }
        if (!ps.ok || !ps.data.mediaId || !ps.data.uploadUrl) return await fail(toUiError("Preparar la subida", ps));
        uploaded.push(ps.data.mediaId);
        const bad = await uploadWithProgress(ps.data.uploadUrl, ps.data.headers ?? {}, p.file, (f) => setProgress((cur) => ({ ...cur, [p.id]: f })));
        if (bad !== null) return await fail({ context: "Subir el archivo", status: bad === 0 ? 0 : 502, detail: bad === 0 ? undefined : "El almacenamiento rechazó el archivo (revisa el CORS del bucket de R2)." });
        const conf = await api("/api/social/media/confirm", {
          method: "POST",
          body: JSON.stringify({ mediaId: ps.data.mediaId, accountIds: ids, postKind, width: p.width, height: p.height, ...(p.durationSec ? { durationSec: p.durationSec } : {}) }),
        });
        if (!conf.ok) {
          uploaded.pop(); // el servidor ya descartó este archivo al rechazarlo
          return await fail(toUiError("Confirmar el archivo", conf));
        }
      }

      setStage("Preparando la publicación…");
      const per = chosen.map((a) => ({ accountId: a.id, text: textFor(mode, text, texts, a.id) }));
      const post = await api<{ postId?: string }>("/api/social/posts", {
        method: "POST",
        body: JSON.stringify({
          clientId,
          caption: per[0]?.text ?? text,
          kind: postKind,
          ...(uploaded.length === 1 ? { mediaId: uploaded[0] } : { mediaIds: uploaded }),
          ...(initial?.contentItemId ? { contentItemId: initial.contentItemId } : {}),
          accounts: per.map((x) => (mode === "diff" ? { accountId: x.accountId, caption: x.text } : { accountId: x.accountId })),
          ...(scheduledAt ? { scheduledAt: scheduledAt.toISOString() } : {}),
        }),
      });
      if (!post.ok || !post.data.postId) return await fail(toUiError("Preparar la publicación", post));
      uploaded.length = 0; // ya pertenecen a la publicación
      if (scheduledAt) return onDone("Publicación programada.");
      setStage("Enviando a las redes…");
      const pub = await api<{ status?: string }>(`/api/social/posts/${post.data.postId}/publish`, { method: "POST" });
      if (!pub.ok) return setError(toUiError("Publicar", pub));
      const s = pub.data.status;
      onDone(s === "PUBLISHED" ? "Publicada." : s === "PROCESSING" ? "Enviado. La red está procesando el video; el estado se actualiza solo." : "Publicación enviada: revisa el estado de cada cuenta.");
    } finally {
      setBusy(false);
      setStage(null);
    }
  }

  const full = allowsMany(kind) && picked.length >= MAX_FILES;
  const showPicker = picked.length === 0 || (allowsMany(kind) && !full);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-brand-obsidian/35 p-0 sm:items-center sm:p-4">
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="composer-title" className="flex max-h-full w-full flex-col overflow-hidden rounded-t-surface bg-surface-elevated sm:max-w-xl sm:rounded-surface">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id="composer-title" className="text-base font-semibold text-text-primary">Nueva publicación</h2>
          <button type="button" aria-label="Cerrar" onClick={onClose} className="flex size-11 lg:size-10 items-center justify-center rounded-full text-text-secondary-strong hover:bg-nav-hover">
            <HugeiconsIcon icon={Cancel01Icon} size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-5 overflow-y-auto px-5 py-5">
          <div>
            <span className="crm-section-label mb-2 block">Tipo</span>
            <Segmented label="Tipo de publicación" value={kind} onChange={(v) => changeKind(v as UiKind)} options={(Object.keys(KIND_LABEL) as UiKind[]).map((k) => ({ value: k, label: KIND_LABEL[k] }))} />
          </div>

          <div>
            <span className="crm-section-label mb-2 block">{kind === "REEL" ? "Video" : kind === "STORY" ? "Imagen o video" : picked.length > 1 ? "Imágenes del carrusel" : "Imagen"}</span>
            {picked.length > 0 && (
              <ul className="mb-3 flex flex-wrap gap-3" aria-label="Archivos elegidos">
                {picked.map((p, n) => (
                  <li key={p.id} className="w-24">
                    <div className="relative">
                      {p.video ? (
                        <video src={p.url} muted playsInline preload="metadata" aria-label={`Vista previa de ${p.file.name}`} className="h-32 w-24 rounded-control bg-brand-obsidian object-cover" />
                      ) : (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.url} alt={`Vista previa de ${p.file.name}`} className="h-32 w-24 rounded-control object-cover" />
                      )}
                      {picked.length > 1 && n === 0 && <span className="absolute left-1 top-1 rounded bg-brand-obsidian/70 px-1.5 py-0.5 text-xs font-medium text-white">Portada</span>}
                      <button type="button" aria-label={`Quitar ${p.file.name}`} onClick={() => remove(p.id)} disabled={busy} className="absolute right-1 top-1 flex size-6 items-center justify-center rounded-full bg-brand-obsidian/70 text-white disabled:opacity-40">
                        <HugeiconsIcon icon={Cancel01Icon} size={13} aria-hidden="true" />
                      </button>
                    </div>
                    <p className="mt-1 truncate text-xs text-text-primary">{p.file.name}</p>
                    <p className="text-xs tabular-nums text-text-secondary">{p.width}×{p.height}{p.durationSec ? ` · ${Math.round(p.durationSec)} s` : ""} · {formatBytes(p.file.size)}</p>
                    {busy && progress[p.id] !== undefined && (
                      <span role="progressbar" aria-label={`Subiendo ${p.file.name}`} aria-valuenow={Math.round(progress[p.id] * 100)} aria-valuemin={0} aria-valuemax={100} className="mt-1 block h-1 overflow-hidden rounded-full bg-line">
                        <span className="block h-full bg-action-primary" style={{ width: `${Math.round(progress[p.id] * 100)}%` }} />
                      </span>
                    )}
                    {picked.length > 1 && !busy && (
                      <div className="mt-1 flex gap-1">
                        <button type="button" aria-label={`Mover ${p.file.name} a la izquierda`} disabled={n === 0} onClick={() => setPicked(moveItem(picked, n, -1))} className="flex size-8 items-center justify-center rounded-control border border-line text-text-secondary-strong hover:bg-nav-hover disabled:opacity-30">
                          <HugeiconsIcon icon={ArrowLeft01Icon} size={14} aria-hidden="true" />
                        </button>
                        <button type="button" aria-label={`Mover ${p.file.name} a la derecha`} disabled={n === picked.length - 1} onClick={() => setPicked(moveItem(picked, n, 1))} className="flex size-8 items-center justify-center rounded-control border border-line text-text-secondary-strong hover:bg-nav-hover disabled:opacity-30">
                          <HugeiconsIcon icon={ArrowRight01Icon} size={14} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {showPicker && (
              <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className="flex min-h-24 w-full flex-col items-center justify-center gap-1.5 rounded-surface border border-dashed border-brand-memory bg-surface-app px-4 text-center text-sm text-text-secondary-strong hover:bg-nav-hover disabled:opacity-50">
                <HugeiconsIcon icon={Image01Icon} size={22} aria-hidden="true" />
                <span className="font-medium text-text-primary">{picked.length > 0 ? "Agregar más imágenes" : kind === "REEL" ? "Elegir video" : kind === "STORY" ? "Elegir imagen o video" : "Elegir imagen"}</span>
                <span>{PICK_HELP[kind]}</span>
              </button>
            )}
            <input ref={fileRef} type="file" accept={acceptFor(kind)} multiple={allowsMany(kind)} className="sr-only" aria-label="Archivos de la publicación" onChange={(e) => void choose(e.target.files)} />
            {issue && <p role="alert" className="mt-2 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{issue}</p>}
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
                    <button key={a.id} type="button" role="tab" aria-selected={a.id === activeTab} onClick={() => setTab(a.id)} className={`flex min-h-11 lg:min-h-10 items-center gap-1.5 rounded-control border px-2 text-sm ${a.id === activeTab ? "border-transparent bg-nav-active text-action-ink" : "border-line text-text-secondary-strong"}`}>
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

          {error && <SocialErrorNotice error={error} />}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3.5">
          <p role="status" className="min-w-0 flex-1 text-xs text-text-secondary-strong">{stage ?? shown ?? (when === "later" ? "Se publicará solo a esa hora." : `Se publica ahora en ${chosen.length} ${chosen.length === 1 ? "cuenta" : "cuentas"}, una a una.`)}</p>
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="crm-btn-ghost">Cancelar</button>
            <button type="button" onClick={() => void submit()} disabled={!!shown} className="crm-btn-primary disabled:cursor-not-allowed disabled:opacity-40">{busy ? "Publicando…" : when === "later" ? "Programar" : "Publicar ahora"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
