"use client";

import { useMemo, type ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Idea01Icon, InformationCircleIcon } from "@hugeicons/core-free-icons";
import { bestAndWorst, byDuration, change, DAY_BANDS, findings, groupBy, heatmap, isDaily, platformCompare, timeline, totals, WEEKDAYS, type DashVideo, type Range } from "@/src/lib/video-dashboard";
import { AreaChart, ChartCard, Columns, compact, Donut, HBars, Heatmap, NoData, PlatformCompare, platformColor, Scatter, Sparkline, StackBar } from "./charts";

const nf = new Intl.NumberFormat("es-MX");
const pct = (n: number) => `${n.toLocaleString("es-MX", { minimumFractionDigits: 1, maximumFractionDigits: 2 })} %`;

function Kpi({ label, help, value, delta, spark, deltaIsPoints, prevLabel }: { label: string; help: string; value: string; delta: number | null; spark: number[]; deltaIsPoints?: boolean; prevLabel?: string }) {
  const up = delta != null && delta > 0;
  const flat = delta != null && Math.abs(delta) < 0.05;
  return (
    <div className="flex min-w-0 flex-col justify-between gap-2 bg-surface-elevated px-4 py-4 sm:px-5">
      <dt className="flex items-center gap-1 text-xs font-semibold text-text-secondary">
        {label}
        <span title={help} className="inline-flex cursor-help text-text-secondary/70 hover:text-text-primary"><HugeiconsIcon icon={InformationCircleIcon} size={13} /><span className="sr-only">{help}</span></span>
      </dt>
      <dd className="flex items-end justify-between gap-2">
        <span className="min-w-0">
          <span className="block truncate text-2xl font-semibold leading-none tracking-[-0.02em] tabular-nums text-text-primary lg:text-[28px]">{value}</span>
          <span className="mt-2 block text-xs text-text-secondary">
            {delta == null ? (prevLabel ? "Sin datos para comparar" : " ") : (
              <>
                <span className={`mr-1 inline-flex items-center rounded-full px-1.5 py-px font-semibold tabular-nums ${flat ? "bg-surface-app text-text-secondary-strong" : up ? "bg-success-soft text-success" : "bg-danger-soft text-danger"}`}>
                  {flat ? "=" : up ? "▲" : "▼"} {Math.abs(delta).toLocaleString("es-MX", { maximumFractionDigits: deltaIsPoints ? 2 : 0 })}{deltaIsPoints ? " pts" : " %"}
                </span>
                <span title={prevLabel ? `Comparado con ${prevLabel}` : undefined}>vs. periodo anterior</span>
              </>
            )}
          </span>
        </span>
        <Sparkline values={spark} className="hidden shrink-0 sm:block" />
      </dd>
    </div>
  );
}

function Ranking({ title, hint, rows, tone, onOpen }: { title: string; hint: string; rows: DashVideo[]; tone: "good" | "bad"; onOpen: (id: string) => void }) {
  const max = Math.max(0.0001, ...rows.map(r => r.engagementPct ?? 0));
  return (
    <ChartCard title={title} hint={hint}>
      {rows.length === 0 ? <NoData>Necesitas al menos 2 publicaciones con alcance para comparar.</NoData> : (
        <ol className="-mx-1 divide-y divide-line">
          {rows.slice(0, 6).map((r, i) => (
            <li key={r.id}>
              <button type="button" onClick={() => onOpen(r.id)} className="group flex w-full items-center gap-3 rounded-md px-1 py-2 text-left hover:bg-surface-app">
                <span className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${tone === "good" && i === 0 ? "bg-highlight text-brand-obsidian" : "bg-surface-app text-text-secondary-strong"}`}>{i + 1}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-text-primary group-hover:underline">{r.title}</span>
                  <span className="mt-1 flex items-center gap-2">
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-app"><span className="block h-full rounded-full" style={{ width: `${(100 * (r.engagementPct ?? 0)) / max}%`, background: tone === "good" ? "#3545D6" : "#9CA3B7" }} /></span>
                    <span className="shrink-0 text-xs text-text-secondary">{r.kind ? `${r.kind} · ` : ""}{r.platform}{r.views != null ? ` · ${compact(r.views)} vistas` : ""}</span>
                  </span>
                </span>
                <span className={`shrink-0 text-sm font-semibold tabular-nums ${tone === "good" ? "text-text-primary" : "text-text-secondary-strong"}`}>{pct(r.engagementPct ?? 0)}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </ChartCard>
  );
}

/** Resumen del periodo: cifras clave con tendencia, conclusiones en lenguaje llano y gráficos que responden preguntas concretas. */
export function VideoOverview({ current, previous, range, onOpen, aiSlot }: { current: DashVideo[]; previous: DashVideo[]; range: Range; onOpen: (id: string) => void; aiSlot?: ReactNode }) {
  const d = useMemo(() => {
    const t = totals(current);
    const p = totals(previous);
    const line = timeline(current, range);
    const compare = range.from != null && previous.length > 0;
    return {
      t, line, compare,
      deltas: {
        count: compare ? change(t.count, p.count) : null,
        views: compare ? change(t.views, p.views) : null,
        reach: compare ? change(t.reach, p.reach) : null,
        eng: compare && t.engagementPct != null && p.engagementPct != null ? t.engagementPct - p.engagementPct : null,
      },
      kinds: groupBy(current, v => v.kind).filter(g => g.key !== "Sin dato"),
      platforms: groupBy(current, v => v.platform).filter(g => g.views > 0).sort((a, b) => b.views - a.views),
      hooks: groupBy(current, v => v.hookType).filter(g => g.key !== "Sin dato" && g.engagementPct != null).slice(0, 6),
      formats: groupBy(current, v => v.format).filter(g => g.key !== "Sin dato" && g.engagementPct != null).slice(0, 6),
      heat: heatmap(current),
      byPlatform: platformCompare(current),
      scatter: current.filter(v => v.reach != null && v.reach > 0 && v.engagementPct != null).map(v => ({ id: v.id, title: v.title, platform: v.platform, x: v.reach!, y: v.engagementPct!, size: v.views ?? 0 })),
      durations: byDuration(current),
      ranks: bestAndWorst(current),
      notes: findings(current),
    };
  }, [current, previous, range]);

  const prevLabel = range.from != null ? "el periodo anterior de la misma duración" : undefined;
  const daily = isDaily(range);
  const spark = (pick: (p: { views: number; count: number }) => number) => d.line.map(pick);
  const platformSummary = d.platforms.map(g => `${g.key}: ${nf.format(g.views)} vistas`).join("; ");

  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-surface border border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
        <Kpi label="Publicaciones" help="Cuántas publicaciones hubo en el periodo: videos, reels, fotos, carruseles e historias." value={nf.format(d.t.count)} delta={d.deltas.count} spark={spark(p => p.count)} prevLabel={prevLabel} />
        <Kpi label="Vistas" help="Total de veces que se vieron tus publicaciones (una persona puede sumar varias)." value={compact(d.t.views)} delta={d.deltas.views} spark={spark(p => p.views)} prevLabel={prevLabel} />
        <Kpi label="Personas alcanzadas" help="Cuentas distintas que vieron al menos una de tus publicaciones (alcance)." value={compact(d.t.reach)} delta={d.deltas.reach} spark={[]} prevLabel={prevLabel} />
        <Kpi label="Tasa de interacción" help="De cada 100 personas alcanzadas, cuántas compartieron o guardaron la publicación. Más alto = el contenido engancha más." value={d.t.engagementPct == null ? "—" : pct(d.t.engagementPct)} delta={d.deltas.eng} deltaIsPoints spark={[]} prevLabel={prevLabel} />
      </dl>

      {d.notes.length > 0 && (
        <section aria-label="Lo que dicen tus datos" className="rounded-surface border border-line bg-surface-elevated px-4 py-3.5 sm:px-5">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-text-primary"><span className="flex size-6 items-center justify-center rounded-full bg-highlight text-brand-obsidian"><HugeiconsIcon icon={Idea01Icon} size={14} /></span>Lo que dicen tus datos</h3>
          <ul className="mt-2 grid gap-x-6 gap-y-1.5 text-sm text-text-secondary-strong md:grid-cols-2">
            {d.notes.map(n => <li key={n} className="flex gap-2"><span aria-hidden className="mt-2 size-1 shrink-0 rounded-full bg-action-primary" />{n}</li>)}
          </ul>
        </section>
      )}

      {aiSlot}

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard className="lg:col-span-2" title="Vistas a lo largo del tiempo" hint={daily ? "Por día de publicación. Las columnas son las publicaciones de ese día." : "Por semana de publicación. Las columnas son las publicaciones de esa semana."}>
          <AreaChart points={d.line} summary={`Vistas por ${daily ? "día" : "semana"}: ${nf.format(d.t.views)} en total.`} />
        </ChartCard>
        <ChartCard title="¿Dónde se ven más?" hint="Reparto de las vistas por plataforma.">
          <Donut items={d.platforms.map(g => ({ label: g.key, value: g.views, color: platformColor(g.key) }))} centerLabel="vistas" summary={platformSummary || "Sin vistas"} />
        </ChartCard>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <ChartCard title="¿Qué tipo de publicación funciona mejor?" hint="Tasa de interacción por tipo: reel, video, foto, carrusel, historia…">
          <HBars items={d.kinds.map(g => ({ label: g.key, value: g.engagementPct, note: `${g.count} · ${compact(g.avgViews)} vistas de media` }))} format={pct} summary={d.kinds.map(g => `${g.key}: ${g.count} publicaciones, ${nf.format(g.avgViews)} vistas de media, ${pct(g.engagementPct ?? 0)} de interacción`).join("; ") || "Sin datos"} />
          {d.kinds.length === 1 && <p className="mt-2 text-xs text-text-secondary">Solo hay un tipo en este periodo. Con más tipos verás cuál rinde mejor.</p>}
        </ChartCard>
        <ChartCard title="Plataformas cara a cara" hint="Medias por publicación, para comparar redes con distinto número de publicaciones.">
          <PlatformCompare rows={d.byPlatform} summary={d.byPlatform.map(r => `${r.platform}: ${nf.format(r.avgViews)} vistas por publicación`).join("; ") || "Sin datos"} />
        </ChartCard>
      </div>

      <ChartCard title="¿Qué publicaciones enganchan de verdad?" hint="Cada círculo es una publicación. Más a la derecha llegó a más gente; más arriba, más la compartieron o guardaron. Tamaño = vistas.">
        <Scatter points={d.scatter} onOpen={onOpen} summary={`${d.scatter.length} publicaciones comparadas por alcance e interacción.`} />
      </ChartCard>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <ChartCard title="¿Qué gancho funciona mejor?" hint="Tasa de interacción según cómo empieza la publicación.">
          <HBars items={d.hooks.map(g => ({ label: g.key, value: g.engagementPct, note: `${g.count} publicaci${g.count === 1 ? "ón" : "ones"}` }))} format={pct} summary={d.hooks.map(g => `${g.key}: ${pct(g.engagementPct ?? 0)}`).join("; ") || "Sin datos"} />
          {d.hooks.length === 0 && <p className="mt-2 text-xs text-text-secondary">Rellena «Tipo de gancho» al editar una publicación para ver esta comparación.</p>}
        </ChartCard>
        <ChartCard title="¿Qué estilo funciona mejor?" hint="Tasa de interacción según el estilo: tutorial, testimonio, detrás de cámaras…">
          <HBars items={d.formats.map(g => ({ label: g.key, value: g.engagementPct, note: `${g.count} publicaci${g.count === 1 ? "ón" : "ones"}` }))} format={pct} summary={d.formats.map(g => `${g.key}: ${pct(g.engagementPct ?? 0)}`).join("; ") || "Sin datos"} />
          {d.formats.length === 0 && <p className="mt-2 text-xs text-text-secondary">Rellena «Formato» al editar una publicación para ver esta comparación.</p>}
        </ChartCard>
        <ChartCard title="¿Cómo reacciona la gente?" hint="Qué hacen las personas después de ver tus publicaciones." className="md:col-span-2 lg:col-span-1">
          <StackBar summary={`Me gusta ${d.t.likes}, compartidos ${d.t.shares}, guardados ${d.t.saves}, comentarios ${d.t.comments}`} parts={[
            ...(d.t.likes > 0 ? [{ label: "Me gusta", value: d.t.likes, hint: "Les gustó" }] : []),
            { label: "Compartidos", value: d.t.shares, hint: "Lo enviaron a alguien" },
            { label: "Guardados", value: d.t.saves, hint: "Lo guardaron para después" },
            { label: "Comentarios", value: d.t.comments, hint: "Dejaron su opinión" },
          ]} />
        </ChartCard>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <ChartCard className="lg:col-span-2" title="¿Cuándo conviene publicar?" hint="Vistas medias por publicación según el día y la hora de publicación (hora de Cancún). El recuadro verde marca el mejor hueco.">
          <Heatmap cells={d.heat} days={WEEKDAYS} bands={DAY_BANDS} summary="Vistas medias por día de la semana y franja horaria." />
        </ChartCard>
        <ChartCard title="¿Cuánto debe durar un video?" hint="Solo videos y reels: tasa de interacción según la duración.">
          <Columns items={d.durations.map(g => ({ label: g.key, value: Number((g.engagementPct ?? 0).toFixed(2)), note: `${g.count} videos` }))} format={pct} summary={d.durations.map(g => `${g.key}: ${pct(g.engagementPct ?? 0)}`).join("; ")} />
        </ChartCard>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Ranking title="Los que mejor funcionaron" hint="El 20 % de publicaciones con más interacción. Repite lo que hicieron." rows={d.ranks.best} tone="good" onOpen={onOpen} />
        <Ranking title="Los que menos funcionaron" hint="El 20 % con menos interacción. Revisa gancho, formato y duración." rows={d.ranks.worst} tone="bad" onOpen={onOpen} />
      </div>
    </div>
  );
}
