"use client";

import { useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowUpRight01Icon, Cancel01Icon, RefreshIcon } from "@hugeicons/core-free-icons";
import { Chip, useDialog } from "@/src/components/ui";
import { KIND_LABEL, NETWORK_LABEL, canDeletePost, canRetryTarget, cancunDay, failureNotice, networksToDelete, postBadge, targetState, type UiKind } from "@/src/lib/social/ui-rules";
import { TONE } from "./SocialCalendar";
import { NetworkIcon } from "./NetworkIcon";
import { SocialErrorNotice } from "./SocialErrorNotice";
import { api, toUiError, type PostTarget, type SocialPost, type UiError } from "./social-api";

type Props = { dayKey: string; clientId: string; posts: SocialPost[]; onClose: () => void; onChanged: () => void };

const DAY = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "long", timeZone: "America/Cancun" });
const HOUR = new Intl.DateTimeFormat("es-MX", { hour: "2-digit", minute: "2-digit", timeZone: "America/Cancun" });

/** Detalle de un día: estado por cuenta, enlace, «Reintentar» y cancelar una programada. */
export function SocialPostDialog({ dayKey, clientId, posts, onClose, onChanged }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, true, onClose);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<UiError | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [alsoNetwork, setAlsoNetwork] = useState(true);
  const [failures, setFailures] = useState<{ account: string; network: string; message: string; reconnect: boolean }[]>([]);
  const [day] = useState(() => DAY.format(new Date(`${dayKey}T12:00:00-05:00`)));

  async function retry(post: SocialPost, t: PostTarget) {
    setBusy(t.id);
    setMessage(null);
    const r = await api(`/api/social/posts/${post.id}/targets/${t.id}/retry`, { method: "POST", body: JSON.stringify(t.outcomeUnknown ? { confirm: true } : {}) });
    setBusy(null);
    if (!r.ok) return setMessage(toUiError("Reintentar la publicación", r));
    onChanged();
  }

  async function cancel(post: SocialPost) {
    setBusy(post.id);
    setMessage(null);
    const r = await api(`/api/social/posts/${post.id}`, { method: "DELETE" });
    setBusy(null);
    if (!r.ok) return setMessage(toUiError("Cancelar la programación", r));
    onChanged();
  }

  async function remove(post: SocialPost, crmOnly: boolean) {
    setBusy(post.id);
    setMessage(null);
    const r = await api<{ code?: string; failures?: typeof failures }>(`/api/social/posts/${post.id}${crmOnly ? "?scope=crm" : ""}`, { method: "DELETE" });
    setBusy(null);
    if (r.ok) return onChanged();
    if (r.status === 409 && r.data.code === "network") return setFailures(r.data.failures ?? []);
    setMessage(toUiError("Borrar la publicación", r));
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-brand-obsidian/35 sm:items-center sm:p-4">
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="day-title" className="flex max-h-full w-full flex-col overflow-hidden rounded-t-surface bg-surface-elevated sm:max-w-md sm:rounded-surface">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id="day-title" className="text-base font-semibold capitalize text-text-primary">{day}</h2>
          <button type="button" aria-label="Cerrar" onClick={onClose} className="flex size-11 lg:size-10 items-center justify-center rounded-full text-text-secondary-strong hover:bg-nav-hover">
            <HugeiconsIcon icon={Cancel01Icon} size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="flex flex-col gap-5 overflow-y-auto px-5 py-4">
          {posts.map((p) => {
            const badge = postBadge(p.status);
            const when = p.publishedAt ?? p.scheduledAt;
            return (
              <section key={p.id} aria-label={`Publicación ${badge.label}`}>
                <div className="mb-1 flex items-center justify-between gap-2">
                  <p className="text-xs tabular-nums text-text-secondary">{[p.kind && p.kind !== "POST" ? KIND_LABEL[p.kind as UiKind] ?? null : null, when && cancunDay(when) === dayKey ? HOUR.format(new Date(when)) : ""].filter(Boolean).join(" · ")}</p>
                  <Chip tone={TONE[badge.tone]}>{badge.label}</Chip>
                </div>
                <p className="line-clamp-3 text-sm text-text-primary">{p.captionBase || "Sin texto"}</p>
                <ul className="mt-2 divide-y divide-line border-y border-line">
                  {p.targets.map((t) => {
                    const s = targetState(t);
                    const canRetry = canRetryTarget(t, p.status);
                    const reconnect = t.failKind === "RECONNECT" && t.status === "FAILED";
                    const notice = failureNotice(t);
                    return (
                      <li key={t.id} className="flex flex-wrap items-center gap-2 py-2.5">
                        <NetworkIcon network={t.account.network} size={24} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-text-primary">{t.account.name}</p>
                          {notice ? (
                            <div className="mt-0.5 text-xs text-text-secondary-strong">
                              <p>{notice.headline}</p>
                              {notice.hint && <p className="mt-0.5 text-text-primary">{notice.hint}</p>}
                              {notice.rows.length > 0 && (
                                <details className="mt-1">
                                  <summary className="cursor-pointer select-none font-medium text-action-ink">Detalles técnicos</summary>
                                  <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 rounded-control bg-surface-app p-2">
                                    {notice.rows.map((r) => (
                                      <div key={r.label} className="contents">
                                        <dt className="text-text-secondary">{r.label}</dt>
                                        <dd className="min-w-0 break-words tabular-nums text-text-primary">{r.value}</dd>
                                      </div>
                                    ))}
                                  </dl>
                                </details>
                              )}
                            </div>
                          ) : (
                            t.error && t.status !== "PUBLISHED" && <p className="text-xs text-text-secondary-strong">{t.error}</p>
                          )}
                        </div>
                        <Chip tone={TONE[s.tone]}>{s.label}</Chip>
                        {t.permalink && (
                          <a href={t.permalink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-action-ink hover:underline">
                            Ver<HugeiconsIcon icon={ArrowUpRight01Icon} size={14} aria-hidden="true" />
                          </a>
                        )}
                        {reconnect && (
                          <a href={`/api/social/connect/meta?clientId=${encodeURIComponent(clientId)}`} className="crm-btn-ghost inline-flex min-h-11! lg:min-h-10! items-center gap-1.5 px-2.5!">
                            <HugeiconsIcon icon={RefreshIcon} size={15} aria-hidden="true" />
                            Reconectar
                          </a>
                        )}
                        {canRetry && !reconnect && (
                          <button type="button" disabled={busy === t.id} onClick={() => void retry(p, t)} className="crm-btn-ghost min-h-11! lg:min-h-10! gap-1.5 px-2.5! disabled:opacity-50">
                            <HugeiconsIcon icon={RefreshIcon} size={15} aria-hidden="true" />
                            {t.outcomeUnknown ? "Reintentar igual" : "Reintentar"}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
                {p.targets.some((t) => t.status === "PROCESSING") && (
                  <p className="mt-2 text-xs text-text-secondary-strong">La red está procesando el video. Esta pantalla se actualiza sola; no hace falta hacer nada.</p>
                )}
                {p.targets.some((t) => t.status === "FAILED" && t.failKind === "TRANSIENT" && t.nextCheckAt) && (
                  <p className="mt-2 text-xs text-text-secondary-strong">Una cuenta falló por un problema pasajero. Se volverá a intentar sola.</p>
                )}
                {p.targets.some((t) => t.outcomeUnknown && t.status === "FAILED") && (
                  <p className="mt-2 text-xs text-text-secondary-strong">La conexión se cortó al publicar. Revisa primero en la red si ya salió; si reintentas podría duplicarse.</p>
                )}
                {canDeletePost(p.status) && deleting !== p.id && (
                  <button type="button" disabled={busy === p.id} onClick={() => { setDeleting(p.id); setAlsoNetwork(true); setFailures([]); }} className="mt-3 text-sm font-medium text-danger hover:underline disabled:opacity-50">
                    Borrar publicación
                  </button>
                )}
                {deleting === p.id && (
                  <div role="group" aria-label="Confirmar el borrado" className="mt-3 rounded-control border border-line bg-surface-app p-3 text-sm">
                    <p className="font-medium text-text-primary">¿Borrar esta publicación?</p>
                    <p className="mt-1 text-text-secondary-strong">Se borran sus archivos guardados y el registro en el CRM. No se puede deshacer.</p>
                    {networksToDelete(p.targets).length > 0 && failures.length === 0 && (
                      <label className="mt-2 flex items-start gap-2 text-text-primary">
                        <input type="checkbox" checked={alsoNetwork} onChange={(e) => setAlsoNetwork(e.target.checked)} className="mt-0.5 size-4" />
                        <span>También borrarla en {networksToDelete(p.targets).map((n) => NETWORK_LABEL[n] ?? n).join(" y ")}</span>
                      </label>
                    )}
                    {failures.length > 0 && (
                      <div role="alert" className="mt-2 rounded-control bg-warning-soft px-3 py-2 text-text-primary">
                        <p className="font-medium">No se pudo borrar en la red. No se borró nada del CRM.</p>
                        <ul className="mt-1 list-disc pl-5">
                          {failures.map((f, n) => <li key={n}><span className="font-medium">{f.account}</span> ({NETWORK_LABEL[f.network] ?? f.network}): {f.message}</li>)}
                        </ul>
                        <p className="mt-1 text-text-secondary-strong">Puedes reintentar o borrarla solo del CRM; en ese caso seguirá publicada en la red y la borras desde su app.</p>
                      </div>
                    )}
                    <div className="mt-3 flex flex-wrap justify-end gap-2">
                      <button type="button" onClick={() => { setDeleting(null); setFailures([]); }} className="crm-btn-ghost min-h-11! lg:min-h-10! px-3!">Cancelar</button>
                      {failures.length > 0 && (
                        <button type="button" disabled={busy === p.id} onClick={() => void remove(p, true)} className="crm-btn-ghost min-h-11! lg:min-h-10! px-3! disabled:opacity-50">Borrar solo del CRM</button>
                      )}
                      <button type="button" disabled={busy === p.id} onClick={() => void remove(p, failures.length === 0 && !alsoNetwork)} className="inline-flex min-h-11 lg:min-h-10 items-center justify-center rounded-control bg-danger px-3 text-sm font-semibold text-white disabled:opacity-50">
                        {busy === p.id ? "Borrando…" : failures.length > 0 ? "Reintentar" : "Borrar"}
                      </button>
                    </div>
                  </div>
                )}
                {p.status === "SCHEDULED" && (
                  <button type="button" disabled={busy === p.id} onClick={() => void cancel(p)} className="mt-3 text-sm font-medium text-danger hover:underline disabled:opacity-50">
                    Cancelar programación
                  </button>
                )}
              </section>
            );
          })}
          {message && <SocialErrorNotice error={message} />}
        </div>
      </div>
    </div>
  );
}
