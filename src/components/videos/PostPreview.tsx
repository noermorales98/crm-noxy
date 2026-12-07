"use client";

import { useRef, useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, Image01Icon, LinkSquare02Icon, PencilEdit02Icon } from "@hugeicons/core-free-icons";
import { useDialog } from "@/src/components/ui";
import { explainPost } from "@/src/lib/post-story";
import { mediaTypeLabel } from "@/src/lib/social/ui-rules";
import { platformColor } from "./charts";

export type PreviewPost = {
  title: string;
  platform: string;
  publishedAt: string | null;
  mediaType?: string | null;
  /** Id de la publicación medida (SocialPostMetric): con él se pide la portada al CRM. */
  metricId?: string | null;
  permalink?: string | null;
  caption?: string | null;
  views: number | null;
  reach: number | null;
  likes?: number | null;
  comments?: number | null;
  shares?: number | null;
  saves?: number | null;
  engagementPct: number | null;
};

const nf = (n: number | null | undefined) => (n == null ? "—" : n.toLocaleString("es-MX"));
const longDate = (iso: string | null) => iso ? new Intl.DateTimeFormat("es-MX", { dateStyle: "long", timeStyle: "short", timeZone: "America/Cancun" }).format(new Date(iso)) : "Sin fecha";

/** Portada servida por el CRM; si Meta ya no la entrega (las URLs caducan), un recuadro con el color de la red. */
export function Thumbnail({ metricId, platform, className = "" }: { metricId?: string | null; platform: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (!metricId || failed) {
    return (
      <div className={`flex items-center justify-center ${className}`} style={{ background: `${platformColor(platform)}14` }}>
        <span className="flex flex-col items-center gap-1 text-xs text-text-secondary"><HugeiconsIcon icon={Image01Icon} size={22} />Sin portada</span>
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element -- imagen privada servida por la API del CRM, no optimizable por next/image
  return <img src={`/api/social/metrics/thumbnail/${encodeURIComponent(metricId)}`} alt="Portada de la publicación" loading="lazy" onError={() => setFailed(true)} className={`object-cover ${className}`} />;
}

/** Ficha de una publicación: portada, cifras con nombres claros y qué significan, para enseñársela al cliente. */
export function PostPreview({ post, averagePct, onClose, onEdit }: { post: PreviewPost; averagePct: number | null; onClose: () => void; onEdit?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useDialog(ref, true, onClose);
  const story = explainPost(post, averagePct);
  const stats = [
    { label: "Vistas", hint: "Veces que se vio", value: nf(post.views) },
    { label: "Personas alcanzadas", hint: "Cuentas distintas", value: nf(post.reach) },
    { label: "Me gusta", hint: "", value: nf(post.likes) },
    { label: "Comentarios", hint: "", value: nf(post.comments) },
    { label: "Compartidos", hint: "Enviado a alguien", value: nf(post.shares) },
    { label: "Guardados", hint: "Para ver después", value: nf(post.saves) },
  ];
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-brand-obsidian/35 sm:items-center sm:p-4">
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="post-preview-title" className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-surface bg-surface-elevated shadow-[0_8px_8px_rgba(11,11,24,0.10)] sm:rounded-surface">
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <p className="flex min-w-0 items-center gap-2 text-sm text-text-secondary">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: platformColor(post.platform) }} />
            <span className="font-semibold text-text-primary">{post.platform}</span>
            {post.mediaType && <span>· {mediaTypeLabel(post.mediaType)}</span>}
            <span className="truncate">· {longDate(post.publishedAt)}</span>
          </p>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="flex size-9 items-center justify-center rounded-control text-text-secondary hover:bg-surface-sidebar"><HugeiconsIcon icon={Cancel01Icon} size={18} /></button>
        </div>
        <div className="grid min-h-0 flex-1 overflow-y-auto sm:grid-cols-[minmax(0,17rem)_1fr]">
          <div className="bg-surface-app p-4 sm:p-5">
            <Thumbnail metricId={post.metricId} platform={post.platform} className="aspect-[4/5] w-full rounded-control" />
          </div>
          <div className="min-w-0 space-y-4 p-5">
            <div>
              <h2 id="post-preview-title" className="text-base font-semibold leading-snug text-text-primary">{post.title}</h2>
              {post.caption && post.caption.trim() !== post.title.trim() && <p className="mt-1.5 line-clamp-4 whitespace-pre-line text-sm text-text-secondary">{post.caption}</p>}
            </div>
            <section aria-label="Qué significan estas cifras" className="rounded-control border border-line bg-surface-app px-4 py-3">
              <p className="text-xs font-semibold text-text-secondary">En pocas palabras</p>
              <ul className="mt-1.5 space-y-1 text-sm text-text-primary">{story.map(s => <li key={s}>{s}</li>)}</ul>
            </section>
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-control border border-line bg-line sm:grid-cols-3">
              {stats.map(s => (
                <div key={s.label} className="bg-surface-elevated px-3 py-2.5">
                  <dt className="text-xs text-text-secondary" title={s.hint || undefined}>{s.label}</dt>
                  <dd className="mt-0.5 text-lg font-semibold tabular-nums text-text-primary">{s.value}</dd>
                </div>
              ))}
            </dl>
            <p className="text-sm text-text-secondary">Tasa de interacción: <strong className="font-semibold tabular-nums text-text-primary">{post.engagementPct == null ? "—" : `${post.engagementPct.toFixed(2)} %`}</strong>{averagePct != null && <> · media de la cuenta {averagePct.toFixed(2)} %</>}</p>
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">
          {onEdit && <button type="button" onClick={onEdit} className="crm-press inline-flex min-h-10 items-center gap-2 rounded-control border border-line px-4 text-sm font-semibold text-text-primary hover:bg-surface-sidebar"><HugeiconsIcon icon={PencilEdit02Icon} size={16} />Editar datos</button>}
          {post.permalink && <a href={post.permalink} target="_blank" rel="noopener noreferrer" className="crm-press inline-flex min-h-10 items-center gap-2 rounded-control bg-action-primary px-4 text-sm font-semibold text-action-primary-foreground hover:bg-action-secondary"><HugeiconsIcon icon={LinkSquare02Icon} size={16} />Ver en {post.platform}</a>}
        </div>
      </div>
    </div>
  );
}
