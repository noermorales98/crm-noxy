"use client";

import { useEffect, useState } from "react";
import { ErrorState, Segmented, Skeleton } from "@/src/components/ui";
import { api } from "./social-api";
import { BarChart, LineChart } from "./charts";
import { SocialRanking } from "./SocialRanking";
import { pdfFileName, type Report } from "@/src/lib/social/metrics-report";
import { cell, pct } from "@/src/lib/social/metrics-ranking";
import { NETWORK_LABEL } from "@/src/lib/social/ui-rules";

type Days = "7" | "30" | "90";

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-surface border border-line bg-surface-elevated px-4 py-3">
      <p className="text-xs text-text-secondary">{label}</p>
      <p className="mt-0.5 text-xl font-semibold tabular-nums text-text-primary">{value}</p>
      {hint && <p className="mt-0.5 text-xs tabular-nums text-text-secondary">{hint}</p>}
    </div>
  );
}

/** Estadísticas de redes de una marca: reporte con gráficos, PDF, «actualizar ahora» y el ranking de publicaciones. */
export function SocialInsights({ clients }: { clients: { id: string; name: string }[] }) {
  const [picked, setPicked] = useState("");
  const [days, setDays] = useState<Days>("30");
  const [refreshKey, setRefreshKey] = useState(0);
  const [retry, setRetry] = useState(0);
  const [res, setRes] = useState<{ key: string; report: Report | null; denied: boolean } | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState<"refresh" | "pdf" | null>(null);

  const clientId = picked || clients[0]?.id || "";
  const brand = clients.find((c) => c.id === clientId)?.name ?? "";
  const key = `${clientId}|${days}|${refreshKey}|${retry}`;

  useEffect(() => {
    if (!clientId) return;
    let off = false;
    void api<Report>(`/api/social/metrics/report?clientId=${encodeURIComponent(clientId)}&dias=${days}`).then((r) => {
      if (!off) setRes({ key, report: r.ok && Array.isArray(r.data.followers) ? r.data : null, denied: r.status === 403 });
    });
    return () => { off = true; };
  }, [clientId, days, key]);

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
          <h2 className="text-base font-semibold text-text-primary">Estadísticas de redes</h2>
          <p className="text-xs text-text-secondary">Instagram y Facebook, medido por el CRM. Se actualiza una vez al día.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="insights-client">Marca</label>
          <select id="insights-client" value={clientId} onChange={(e) => setPicked(e.target.value)} className="crm-input w-auto min-w-40 max-w-56">
            {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <Segmented label="Periodo del reporte" value={days} onChange={(v) => setDays(v as Days)} options={[{ value: "7", label: "7 días" }, { value: "30", label: "30 días" }, { value: "90", label: "90 días" }]} />
          <button type="button" onClick={() => void refresh()} disabled={busy !== null || denied} className="crm-press inline-flex min-h-11 items-center justify-center rounded-control border border-line px-4 text-sm font-semibold text-text-primary hover:bg-surface-sidebar disabled:opacity-50 lg:min-h-10">{busy === "refresh" ? "Actualizando…" : "Actualizar ahora"}</button>
          <button type="button" onClick={() => void downloadPdf()} disabled={busy !== null || !fresh || denied} className="crm-press inline-flex min-h-11 items-center justify-center rounded-control bg-action-primary px-4 text-sm font-semibold text-action-primary-foreground hover:bg-action-secondary disabled:opacity-50 lg:min-h-10">{busy === "pdf" ? "Generando…" : "Descargar PDF"}</button>
        </div>
      </div>
      <p role="status" aria-live="polite" className={notice ? (notice.tone === "ok" ? "mb-3 text-sm text-success" : "mb-3 text-sm text-danger") : "sr-only"}>{notice?.text ?? ""}</p>

      {reportFailed && !report ? <ErrorState title="No se pudo cargar el reporte" onRetry={() => setRetry((n) => n + 1)} /> : null}
      {!denied && !reportFailed && (loading && !report ? <div className="overflow-hidden rounded-surface border border-line bg-surface-elevated"><Skeleton shape="rows" count={3} label="Cargando el reporte" /></div> : report && (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Kpi label="Publicaciones" value={String(report.totals.posts)} />
            <Kpi label="Vistas" value={cell(report.totals.views)} />
            <Kpi label="Alcance" value={cell(report.totals.reach)} />
            <Kpi label="Interacción media" value={pct(report.totals.engagementPct)} />
            <Kpi label="Seguidores en Instagram" value={cell(ig?.last ?? null)} hint={ig?.delta != null ? `${ig.delta >= 0 ? "+" : ""}${ig.delta} en el periodo` : "Sin historia suficiente"} />
          </div>
          <div className="mb-4 grid gap-4 lg:grid-cols-2">
            <div className="rounded-surface border border-line bg-surface-elevated p-4"><LineChart title="Seguidores" series={series} labels={labels} summary={followersSummary} /></div>
            <div className="rounded-surface border border-line bg-surface-elevated p-4"><LineChart title="Alcance diario" zeroBased series={[{ key: "REACH", points: report.reachDaily }]} labels={labels} summary={`${report.reachDaily.length} días con dato`} /></div>
          </div>
          <div className="mb-4 rounded-surface border border-line bg-surface-elevated p-4">
            <BarChart title="Vistas por tipo de publicación" items={report.byType.map((b) => ({ label: `${NETWORK_LABEL[b.network] ?? b.network} · ${b.mediaType}`, value: b.views }))} summary={report.byType.map((b) => `${b.mediaType}: ${cell(b.views)} vistas`).join("; ") || "sin datos"} />
          </div>
        </>
      ))}
      <SocialRanking clientId={clientId} hasClients={clients.length > 0} refreshKey={refreshKey} />
    </section>
  );
}
