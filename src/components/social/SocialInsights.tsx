"use client";

import { useEffect, useState } from "react";
import { ErrorState, Skeleton } from "@/src/components/ui";
import { api } from "./social-api";
import { LineChart } from "./charts";
import { SocialRanking, type RankingRow } from "./SocialRanking";
import { pdfFileName, type Report } from "@/src/lib/social/metrics-report";
import { cell, pct } from "@/src/lib/social/metrics-ranking";
import { MEDIA_TYPE, mediaTypeLabel, NETWORK_LABEL } from "@/src/lib/social/ui-rules";

/** Periodo que manda la página: parámetros para el reporte y para el ranking, y su nombre en palabras. */
export type SocialPeriod = { report: string; ranking: string; label: string };

function Kpi({ label, value, hint, help }: { label: string; value: string; hint?: string; help: string }) {
  return (
    <div className="bg-surface-elevated px-4 py-3">
      <p className="text-xs font-semibold text-text-secondary" title={help}>{label}<span className="sr-only">. {help}</span></p>
      <p className="mt-0.5 text-xl font-semibold tabular-nums text-text-primary">{value}</p>
      {hint && <p className="mt-0.5 text-xs tabular-nums text-text-secondary">{hint}</p>}
    </div>
  );
}

/** Estadísticas de redes de una marca: reporte con gráficos, PDF, «actualizar ahora» y el ranking de publicaciones. */
/** Qué tipo de publicación rinde más: cuántas hubo, cuántas vistas sumaron y cuántas consigue cada una de media. */
function TypeBreakdown({ rows }: { rows: Report["byType"] }) {
  const list = rows.filter((r) => r.posts > 0).map((r) => ({ ...r, avg: r.views == null ? null : Math.round(r.views / r.posts) })).sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1));
  if (!list.length) return <p className="py-6 text-center text-sm text-text-secondary">Sin publicaciones en este periodo.</p>;
  const max = Math.max(1, ...list.map((r) => r.avg ?? 0));
  return (
    <ul className="divide-y divide-line" aria-label="Rendimiento por tipo de publicación">
      {list.map((r, i) => {
        const info = MEDIA_TYPE[r.mediaType.toUpperCase()];
        return (
          <li key={`${r.network}-${r.mediaType}`} className="grid grid-cols-1 gap-2 py-3 sm:grid-cols-[minmax(0,14rem)_1fr_auto] sm:items-center sm:gap-4">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-sm font-semibold text-text-primary">{mediaTypeLabel(r.mediaType)}<span className="rounded-full border border-line px-2 text-xs font-medium text-text-secondary">{NETWORK_LABEL[r.network] ?? r.network}</span></p>
              {info && <p className="mt-0.5 truncate text-xs text-text-secondary">{info.hint}</p>}
            </div>
            <div className="min-w-0">
              <div className="h-2.5 overflow-hidden rounded-full bg-surface-app"><div className="h-full rounded-full" style={{ width: `${Math.max(2, (100 * (r.avg ?? 0)) / max)}%`, background: i === 0 ? "#3545D6" : "#7F96F9" }} /></div>
              <p className="mt-1 text-xs tabular-nums text-text-secondary">{r.posts} {r.posts === 1 ? "publicación" : "publicaciones"} · {cell(r.views)} vistas en total{r.engagementPct != null ? ` · ${pct(r.engagementPct)} de interacción` : ""}</p>
            </div>
            <p className="text-right tabular-nums"><span className="text-lg font-semibold text-text-primary">{cell(r.avg)}</span><span className="block text-xs text-text-secondary">vistas por publicación</span></p>
          </li>
        );
      })}
    </ul>
  );
}

/** `clientId`: la marca que elige la página (selector único y recordado); vacío = la primera. */
/** `onReport`: abre el reporte PDF personalizable de la página. `onOpenPost`: abre la ficha de una publicación (con la interacción media del periodo). */
export function SocialInsights({ clients, period, clientId: chosen = "", onReport, onOpenPost }: { clients: { id: string; name: string }[]; period: SocialPeriod; clientId?: string; onReport?: () => void; onOpenPost?: (row: RankingRow, averagePct: number | null) => void }) {
  const [refreshKey, setRefreshKey] = useState(0);
  const [retry, setRetry] = useState(0);
  const [res, setRes] = useState<{ key: string; report: Report | null; denied: boolean } | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState<"refresh" | "pdf" | null>(null);

  const clientId = (clients.some((c) => c.id === chosen) ? chosen : "") || clients[0]?.id || "";
  const brand = clients.find((c) => c.id === clientId)?.name ?? "";
  const key = `${clientId}|${period.report}|${refreshKey}|${retry}`;

  useEffect(() => {
    if (!clientId) return;
    let off = false;
    void api<Report>(`/api/social/metrics/report?clientId=${encodeURIComponent(clientId)}&${period.report}`).then((r) => {
      if (!off) setRes({ key, report: r.ok && Array.isArray(r.data.followers) ? r.data : null, denied: r.status === 403 });
    });
    return () => { off = true; };
  }, [clientId, period.report, key]);

  const current = res?.key === key ? res : null;
  const report = current?.report ?? res?.report ?? null; // mientras llega lo nuevo se sigue viendo lo anterior
  const fresh = current?.report ?? null; // el PDF solo sale de datos de la marca y el periodo elegidos ahora
  const reportFailed = !!current && current.report === null && !current.denied;
  const loading = !!clientId && !current;
  const denied = current?.denied === true;

  async function refresh() {
    if (busy || !clientId) return;
    setBusy("refresh");
    setNotice(null);
    const r = await api<{ error?: string; measured?: number; failed?: number }>("/api/social/metrics/refresh", { method: "POST", body: JSON.stringify({ clientId }) });
    if (r.ok) {
      const failed = r.data.failed ?? 0;
      setNotice(failed > 0
        ? { tone: "error", text: `${failed} ${failed === 1 ? "cuenta no se pudo leer" : "cuentas no se pudieron leer"} (permiso faltante, acceso vencido o límite de Meta); revisa el estado más abajo. Publicaciones leídas: ${r.data.measured ?? 0}.` }
        : { tone: "ok", text: `Estadísticas actualizadas (${r.data.measured ?? 0} publicaciones leídas).` });
      setRefreshKey((k) => k + 1);
    } else if (r.status === 429) setNotice({ tone: "error", text: r.data.error ?? "Ya se actualizó hace poco. Intenta en unos minutos." });
    else if (r.status === 403) setNotice({ tone: "error", text: "No tienes permiso para actualizar las estadísticas." });
    else setNotice({ tone: "error", text: "No se pudo actualizar. Intenta de nuevo en unos minutos." });
    setBusy(null);
  }

  async function downloadPdf() {
    if (busy || !fresh) return;
    setBusy("pdf");
    setNotice(null);
    try {
      const { buildMetricsPdf } = await import("@/src/lib/social/metrics-pdf");
      const doc = await buildMetricsPdf(fresh, brand);
      doc.save(pdfFileName(brand, fresh));
    } catch {
      setNotice({ tone: "error", text: "No se pudo generar el PDF. Intenta de nuevo." });
    }
    setBusy(null);
  }

  if (clients.length === 0) return null;
  const ig = report?.followers.find((f) => f.network === "INSTAGRAM");
  const labels = { ...NETWORK_LABEL, REACH: "Alcance" };
  const series = report?.followers.map((f) => ({ key: f.network, points: f.points })) ?? [];
  const followersSummary = report?.followers.map((f) => `${NETWORK_LABEL[f.network] ?? f.network}: ${cell(f.last)}${f.delta !== null ? ` (${f.delta >= 0 ? "+" : ""}${f.delta})` : ""}`).join("; ") || "sin datos";

  return (
    <section className="mb-5" aria-label="Estadísticas de redes">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-text-primary">Estadísticas de redes · {brand}</h2>
          <p className="text-xs text-text-secondary">Instagram y Facebook · {period.label} · medido por el CRM una vez al día.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => void refresh()} disabled={busy !== null || denied} className="crm-press inline-flex min-h-11 items-center justify-center rounded-control border border-line px-4 text-sm font-semibold text-text-primary hover:bg-surface-sidebar disabled:opacity-50 lg:min-h-10">{busy === "refresh" ? "Actualizando…" : "Actualizar ahora"}</button>
          {onReport
            ? <button type="button" onClick={onReport} disabled={denied} className="crm-press inline-flex min-h-11 items-center justify-center rounded-control bg-action-primary px-4 text-sm font-semibold text-action-primary-foreground hover:bg-action-secondary disabled:opacity-50 lg:min-h-10">Reporte PDF</button>
            : <button type="button" onClick={() => void downloadPdf()} disabled={busy !== null || !fresh || denied} className="crm-press inline-flex min-h-11 items-center justify-center rounded-control bg-action-primary px-4 text-sm font-semibold text-action-primary-foreground hover:bg-action-secondary disabled:opacity-50 lg:min-h-10">{busy === "pdf" ? "Generando…" : "Descargar PDF"}</button>}
        </div>
      </div>
      <p role="status" aria-live="polite" className={notice ? (notice.tone === "ok" ? "mb-3 text-sm text-success" : "mb-3 text-sm text-danger") : "sr-only"}>{notice?.text ?? ""}</p>

      {reportFailed && !report ? <ErrorState title="No se pudo cargar el reporte" onRetry={() => setRetry((n) => n + 1)} /> : null}
      {!denied && !reportFailed && (loading && !report ? <div className="overflow-hidden rounded-surface border border-line bg-surface-elevated"><Skeleton shape="rows" count={3} label="Cargando el reporte" /></div> : report && (
        <>
          <div className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-surface border border-line bg-line lg:grid-cols-5">
            <Kpi label="Publicaciones" help="Cuántas publicaciones (fotos, carruseles, reels…) hubo en el periodo." value={String(report.totals.posts)} />
            <Kpi label="Vistas" help="Veces que se vieron tus publicaciones. Una persona puede sumar varias." value={cell(report.totals.views)} />
            <Kpi label="Personas alcanzadas" help="Cuentas distintas que vieron al menos una publicación." value={cell(report.totals.reach)} />
            <Kpi label="Tasa de interacción" help="De cada 100 personas alcanzadas, cuántas dieron me gusta, comentaron, guardaron o compartieron." value={pct(report.totals.engagementPct)} />
            <Kpi label="Seguidores en Instagram" help="Seguidores al final del periodo y cuánto cambió." value={cell(ig?.last ?? null)} hint={ig?.delta != null ? `${ig.delta >= 0 ? "+" : ""}${ig.delta} en el periodo` : "Sin historia suficiente"} />
          </div>
          <div className="mb-4 grid gap-4 lg:grid-cols-2">
            <div className="rounded-surface border border-line bg-surface-elevated p-4"><LineChart title="Seguidores" series={series} labels={labels} summary={followersSummary} /></div>
            <div className="rounded-surface border border-line bg-surface-elevated p-4"><LineChart title="Personas alcanzadas por día" zeroBased series={[{ key: "REACH", points: report.reachDaily }]} labels={labels} summary={`${report.reachDaily.length} días con dato`} /></div>
          </div>
          <div className="mb-4 rounded-surface border border-line bg-surface-elevated p-4 sm:p-5">
            <h3 className="text-sm font-semibold text-text-primary">¿Qué tipo de publicación funciona mejor?</h3>
            <p className="mt-0.5 text-xs text-text-secondary">Ordenado por vistas medias: cuántas veces se vio, de media, cada publicación de ese tipo.</p>
            <TypeBreakdown rows={report.byType} />
          </div>
        </>
      ))}
      <SocialRanking clientId={clientId} hasClients={clients.length > 0} refreshKey={refreshKey} period={period} onOpen={onOpenPost ? (row) => onOpenPost(row, report?.totals.engagementPct ?? null) : undefined} />
    </section>
  );
}
