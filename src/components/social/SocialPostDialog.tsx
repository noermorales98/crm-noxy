"use client";

import { useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowUpRight01Icon, Cancel01Icon, RefreshIcon } from "@hugeicons/core-free-icons";
import { Chip, useDialog } from "@/src/components/ui";
import { KIND_LABEL, canRetryTarget, cancunDay, postBadge, targetState, type UiKind } from "@/src/lib/social/ui-rules";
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

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-brand-obsidian/35 sm:items-center sm:p-4">
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="day-title" className="flex max-h-full w-full flex-col overflow-hidden rounded-t-surface bg-surface-elevated sm:max-w-md sm:rounded-surface">
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id="day-title" className="text-base font-semibold capitalize text-text-primary">{day}</h2>
          <button type="button" aria-label="Cerrar" onClick={onClose} className="flex size-9 items-center justify-center rounded-full text-text-secondary-strong hover:bg-nav-hover">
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
                    return (
                      <li key={t.id} className="flex flex-wrap items-center gap-2 py-2.5">
                        <NetworkIcon network={t.account.network} size={24} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-text-primary">{t.account.name}</p>
                          {t.error && t.status !== "PUBLISHED" && <p className="text-xs text-text-secondary-strong">{t.error}</p>}
                        </div>
                        <Chip tone={TONE[s.tone]}>{s.label}</Chip>
                        {t.permalink && (
                          <a href={t.permalink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-action-ink hover:underline">
                            Ver<HugeiconsIcon icon={ArrowUpRight01Icon} size={14} aria-hidden="true" />
                          </a>
                        )}
                        {reconnect && (
                          <a href={`/api/social/connect/meta?clientId=${encodeURIComponent(clientId)}`} className="crm-btn-ghost inline-flex min-h-9! items-center gap-1.5 px-2.5!">
                            <HugeiconsIcon icon={RefreshIcon} size={15} aria-hidden="true" />
                            Reconectar
                          </a>
                        )}
                        {canRetry && !reconnect && (
                          <button type="button" disabled={busy === t.id} onClick={() => void retry(p, t)} className="crm-btn-ghost min-h-9! gap-1.5 px-2.5! disabled:opacity-50">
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
