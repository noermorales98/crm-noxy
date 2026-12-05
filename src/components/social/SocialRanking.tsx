"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Chip, DataTable, EmptyState, ErrorState, Skeleton } from "@/src/components/ui";
import { api } from "./social-api";
import { cell, pct, SORT_KEYS, SORT_LABEL, type SortKey } from "@/src/lib/social/metrics-ranking";
import { NETWORK_LABEL } from "@/src/lib/social/ui-rules";

type Row = {
  id: string; network: string; mediaType: string; permalink: string | null; caption: string | null; thumbnailUrl: string | null; publishedAt: string;
  views: number | null; reach: number | null; likes: number | null; comments: number | null; saves: number | null; shares: number | null;
  engagementPct: number | null; fromCrm: boolean; contentItemId: string | null; accountName: string;
};
type Account = { id: string; network: string; name: string; status: string; text: string };
type Data = { rows: Row[]; accounts: Account[] };

const date = (iso: string) => new Date(iso).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "numeric", timeZone: "America/Cancun" });
const num = (v: number | null) => <span className="tabular-nums text-text-secondary">{cell(v)}</span>;

/** Ranking de publicaciones medidas de una marca (Instagram y Facebook), con el estado de medición de sus cuentas. */
export function SocialRanking({ clients }: { clients: { id: string; name: string }[] }) {
  const [picked, setPicked] = useState("");
  const [sort, setSort] = useState<SortKey>("views");
  const [tick, setTick] = useState(0);
  const [res, setRes] = useState<{ key: string; data: Data | null } | null>(null);

  const clientId = picked || clients[0]?.id || "";
  const key = `${clientId}|${sort}|${tick}`;
  useEffect(() => {
    if (!clientId) return;
    let off = false;
    void api<Data>(`/api/social/metrics/ranking?clientId=${encodeURIComponent(clientId)}&orden=${sort}`).then((r) => {
      if (!off) setRes({ key, data: r.ok && Array.isArray(r.data.rows) ? r.data : null });
    });
    return () => { off = true; };
  }, [clientId, sort, key]);

  const current = res?.key === key ? res : null;
  const data = current?.data ?? res?.data ?? null; // mientras llega lo nuevo se sigue viendo lo anterior
  const loading = !!clientId && !current;
  const failed = !!current && current.data === null;

  const attention = data?.accounts.filter((a) => a.status !== "OK") ?? [];

  return (
    <section className="mb-5 overflow-hidden rounded-surface border border-line bg-surface-elevated">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-text-primary">Ranking de publicaciones en redes</h2>
          <p className="text-xs text-text-secondary">Instagram y Facebook, medido por el CRM. Se actualiza una vez al día.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="rank-client">Marca</label>
          <select id="rank-client" value={clientId} onChange={(e) => setPicked(e.target.value)} className="crm-input w-auto min-w-40 max-w-56">
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <label className="sr-only" htmlFor="rank-sort">Ordenar por</label>
          <select id="rank-sort" value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="crm-input w-auto">
            {SORT_KEYS.map((k) => <option key={k} value={k}>Ordenar por {SORT_LABEL[k].toLowerCase()}</option>)}
          </select>
        </div>
      </header>

      {attention.length > 0 && (
        <ul className="space-y-1 border-b border-line bg-surface-sidebar px-4 py-3 text-sm text-text-secondary sm:px-5">
          {attention.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-x-2">
              <Chip>{NETWORK_LABEL[a.network] ?? a.network}</Chip><span className="font-medium text-text-primary">{a.name}</span><span>{a.text}</span>
              {a.status !== "PENDING" && a.status !== "ERROR" && <Link href={`/contenido/social?cliente=${encodeURIComponent(clientId)}`} className="font-semibold text-action-primary underline-offset-2 hover:underline">Ir a Social Hub</Link>}
            </li>
          ))}
        </ul>
      )}

      {loading && !data ? <Skeleton shape="rows" count={4} label="Cargando estadísticas" /> : failed ? <ErrorState title="No se pudieron cargar las estadísticas" onRetry={() => setTick((t) => t + 1)} /> : (
        <DataTable
          label="Ranking de publicaciones en redes"
          rows={data?.rows ?? []}
          getKey={(r) => r.id}
          empty={<EmptyState title="Aún no hay publicaciones medidas" body={clients.length === 0 ? "Crea una marca y conecta sus cuentas en Social Hub." : "Conecta las cuentas de esta marca en Social Hub con el permiso de estadísticas. La primera medición llega en la próxima pasada diaria."} action={clientId ? <Link href={`/contenido/social?cliente=${encodeURIComponent(clientId)}`} className="text-sm font-semibold text-action-primary hover:underline">Abrir Social Hub</Link> : undefined} />}
          columns={[
            { key: "date", header: "Fecha", render: (r) => <span className="whitespace-nowrap tabular-nums text-text-secondary">{date(r.publishedAt)}</span> },
            { key: "post", header: "Publicación", render: (r) => (
              <div className="flex min-w-0 max-w-xs items-center gap-2">
                {r.thumbnailUrl ? <img src={r.thumbnailUrl} alt="" loading="lazy" className="size-10 shrink-0 rounded-control object-cover" /> : <span className="size-10 shrink-0 rounded-control bg-surface-sidebar" />}
                <div className="min-w-0"><p className="truncate text-text-primary">{r.caption ?? "Sin texto"}</p><p className="truncate text-xs text-text-secondary">{NETWORK_LABEL[r.network] ?? r.network} · {r.mediaType}{r.fromCrm ? "" : " · fuera del CRM"}</p></div>
              </div>
            ) },
            { key: "views", header: "Vistas", align: "right", render: (r) => num(r.views) },
            { key: "reach", header: "Alcance", align: "right", render: (r) => num(r.reach) },
            { key: "likes", header: "Me gusta", align: "right", render: (r) => num(r.likes) },
            { key: "saves", header: "Guard.", align: "right", render: (r) => num(r.saves) },
            { key: "comments", header: "Coment.", align: "right", render: (r) => num(r.comments) },
            { key: "shares", header: "Comp.", align: "right", render: (r) => num(r.shares) },
            { key: "eng", header: "Interacción", align: "right", render: (r) => <span className="font-semibold tabular-nums text-text-primary">{pct(r.engagementPct)}</span> },
            { key: "links", header: "Enlaces", render: (r) => (
              <span className="flex gap-3 whitespace-nowrap text-sm">
                {r.permalink && <a href={r.permalink} target="_blank" rel="noopener noreferrer" className="font-semibold text-action-primary hover:underline">Abrir en la red</a>}
                {r.contentItemId && <Link href={`/contenido/${encodeURIComponent(clientId)}`} className="font-semibold text-action-primary hover:underline">Pieza</Link>}
              </span>
            ) },
          ]}
          mobileRow={(r) => (
            <div className="min-w-0 flex-1 py-2">
              <div className="flex items-start justify-between gap-3"><p className="min-w-0 truncate font-medium text-text-primary">{r.caption ?? "Sin texto"}</p><span className="shrink-0 font-semibold tabular-nums text-text-primary">{pct(r.engagementPct)}</span></div>
              <p className="mt-1 text-xs text-text-secondary">{date(r.publishedAt)} · {NETWORK_LABEL[r.network] ?? r.network}{r.fromCrm ? "" : " · fuera del CRM"}</p>
              <p className="text-xs tabular-nums text-text-secondary">{cell(r.views)} vistas · {cell(r.reach)} alcance · {cell(r.likes)} me gusta</p>
            </div>
          )}
        />
      )}
      <p className="border-t border-line px-4 py-2 text-xs text-text-secondary sm:px-5">«—» significa que la red no entregó ese dato; no es cero. Interacción = interacciones ÷ alcance.</p>
    </section>
  );
}
