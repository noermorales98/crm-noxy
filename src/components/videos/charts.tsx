"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

// Gráficos SVG del panel de videos. Sin librería: cada uno se mide con ResizeObserver para que el texto no se deforme,
// lleva etiquetas directas (el color nunca es la única señal) y un resumen en texto para lectores de pantalla.
// Paleta de gráficas fija (DESIGN.md: las gráficas quedan fuera de los temas personales).
export const CHART_COLORS = ["#3545D6", "#7F96F9", "#0B0B18", "#9CA3B7", "#C3CCFB", "#5363EE"] as const;

const nf = new Intl.NumberFormat("es-MX");
export const compact = (n: number) => new Intl.NumberFormat("es-MX", { notation: "compact", maximumFractionDigits: 1 }).format(n);

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

function niceMax(n: number) {
  if (n <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(n));
  const f = n / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

/** Tarjeta de gráfico: título claro, una línea que explica qué se mide y el gráfico. */
export function ChartCard({ title, hint, children, className = "", aside }: { title: string; hint?: string; children: ReactNode; className?: string; aside?: ReactNode }) {
  return (
    <section className={`min-w-0 rounded-surface border border-line bg-surface-elevated p-4 sm:p-5 ${className}`}>
      <header className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
          {hint && <p className="mt-0.5 text-xs text-text-secondary">{hint}</p>}
        </div>
        {aside}
      </header>
      {children}
    </section>
  );
}

export function NoData({ children = "Aún no hay datos suficientes en este periodo." }: { children?: ReactNode }) {
  return <p className="flex min-h-32 items-center justify-center rounded-control bg-surface-app px-4 text-center text-xs text-text-secondary">{children}</p>;
}

/** Minigráfico de tendencia para las cifras clave. Decorativo: la cifra y la variación ya están en texto. */
export function Sparkline({ values, className = "" }: { values: number[]; className?: string }) {
  if (values.length < 2 || values.every(v => v === 0)) return null;
  const w = 96, h = 28, max = Math.max(...values) || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 2 - (v / max) * (h - 4)] as const);
  const d = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} aria-hidden className={`h-7 w-24 overflow-visible ${className}`}>
      <path d={`${d}L${w},${h}L0,${h}Z`} fill="var(--color-action-primary)" opacity={0.08} />
      <path d={d} fill="none" stroke="var(--color-action-primary)" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** Área con columnas de fondo: vistas (área) y número de videos publicados (columnas). Muestra el detalle al pasar el cursor. */
export function AreaChart({ points, summary }: { points: { label: string; views: number; count: number }[]; summary: string }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const h = 220, top = 12, bottom = 24, left = 40, right = 8;
  if (!points.length || points.every(p => p.views === 0 && p.count === 0)) return <NoData />;
  const w = Math.max(width, 280);
  const plotW = w - left - right, plotH = h - top - bottom;
  const max = niceMax(Math.max(...points.map(p => p.views)));
  const maxCount = Math.max(1, ...points.map(p => p.count));
  const step = points.length > 1 ? plotW / (points.length - 1) : 0;
  const x = (i: number) => left + (points.length > 1 ? i * step : plotW / 2);
  const y = (v: number) => top + plotH - (v / max) * plotH;
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.views).toFixed(1)}`).join("");
  const colW = Math.max(2, Math.min(18, (plotW / points.length) * 0.5));
  const ticks = [0, 0.5, 1].map(f => f * max);
  const labelEvery = Math.ceil(points.length / Math.max(2, Math.floor(plotW / 72)));
  const active = hover != null ? points[hover] : null;
  return (
    <div ref={ref} className="relative min-w-0">
      <svg width={w} height={h} role="img" aria-label={summary} className="block max-w-full"
        onMouseLeave={() => setHover(null)}
        onMouseMove={e => {
          const r = e.currentTarget.getBoundingClientRect();
          const i = Math.round((e.clientX - r.left - left) / (step || 1));
          setHover(Math.min(points.length - 1, Math.max(0, i)));
        }}>
        <defs>
          <linearGradient id="vd-area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="#3545D6" stopOpacity={0.22} />
            <stop offset="100%" stopColor="#3545D6" stopOpacity={0} />
          </linearGradient>
        </defs>
        {ticks.map(t => (
          <g key={t}>
            <line x1={left} x2={w - right} y1={y(t)} y2={y(t)} stroke="var(--color-border-subtle)" strokeDasharray={t ? "3 4" : undefined} />
            <text x={left - 8} y={y(t) + 4} textAnchor="end" fontSize={11} fill="var(--color-text-secondary)">{compact(t)}</text>
          </g>
        ))}
        {points.map((p, i) => p.count > 0 && (
          <rect key={`c${i}`} x={x(i) - colW / 2} width={colW} y={top + plotH - (p.count / maxCount) * plotH * 0.35} height={(p.count / maxCount) * plotH * 0.35} rx={2} fill="#7F96F9" opacity={hover === i ? 0.55 : 0.28} />
        ))}
        <path d={`${line}L${x(points.length - 1)},${top + plotH}L${x(0)},${top + plotH}Z`} fill="url(#vd-area)" />
        <path d={line} fill="none" stroke="#3545D6" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => i % labelEvery === 0 && (
          <text key={`l${i}`} x={x(i)} y={h - 6} textAnchor={i === 0 ? "start" : "middle"} fontSize={11} fill="var(--color-text-secondary)">{p.label}</text>
        ))}
        {hover != null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={top} y2={top + plotH} stroke="var(--color-text-secondary)" strokeDasharray="2 3" />
            <circle cx={x(hover)} cy={y(points[hover].views)} r={4.5} fill="#fff" stroke="#3545D6" strokeWidth={2} />
          </g>
        )}
      </svg>
      {active && hover != null && (
        <div className="pointer-events-none absolute top-0 z-10 rounded-control border border-line bg-surface-elevated px-3 py-2 text-xs shadow-[0_8px_8px_rgba(11,11,24,0.10)]"
          style={{ left: Math.min(Math.max(0, x(hover) - 70), w - 150), width: 140 }}>
          <p className="font-semibold text-text-primary">{active.label}</p>
          <p className="mt-1 flex justify-between gap-2 text-text-secondary"><span>Vistas</span><span className="font-semibold tabular-nums text-text-primary">{nf.format(active.views)}</span></p>
          <p className="flex justify-between gap-2 text-text-secondary"><span>Videos</span><span className="font-semibold tabular-nums text-text-primary">{active.count}</span></p>
        </div>
      )}
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-text-secondary">
        <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 rounded bg-[#3545D6]" />Vistas</span>
        <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-[#7F96F9]/50" />Videos publicados</span>
      </div>
    </div>
  );
}

/** Dona con la cifra total al centro y leyenda con valor y porcentaje. */
/** Color de cada red, el que la gente reconoce: YouTube rojo, Instagram morado, TikTok negro, Facebook azul. */
export const PLATFORM_COLORS: Record<string, string> = { YouTube: "#FF0000", Instagram: "#8A3AB9", TikTok: "#000000", Facebook: "#1877F2", Otra: "#9CA3B7" };
export const platformColor = (name: string, i = 0) => PLATFORM_COLORS[name] ?? PLATFORM_COLORS[Object.keys(PLATFORM_COLORS).find(k => k.toLowerCase() === name?.trim().toLowerCase()) ?? ""] ?? CHART_COLORS[(i + 3) % CHART_COLORS.length];

export function Donut({ items, centerLabel, format = nf.format, summary }: { items: { label: string; value: number; color?: string }[]; centerLabel: string; format?: (n: number) => string; summary: string }) {
  const total = items.reduce((s, i) => s + i.value, 0);
  const [hover, setHover] = useState<number | null>(null);
  if (total <= 0) return <NoData />;
  const r = 52, c = 2 * Math.PI * r;
  const starts = items.map((_, i) => items.slice(0, i).reduce((acc, it) => acc + (it.value / total) * c, 0));
  const focus = hover != null ? items[hover] : null;
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <svg viewBox="0 0 140 140" role="img" aria-label={summary} className="size-36 shrink-0 -rotate-90">
        <circle cx={70} cy={70} r={r} fill="none" stroke="var(--color-surface-app)" strokeWidth={18} />
        {items.map((it, i) => {
          const len = (it.value / total) * c;
          return <circle key={it.label} cx={70} cy={70} r={r} fill="none" stroke={it.color ?? CHART_COLORS[i % CHART_COLORS.length]} strokeWidth={hover === i ? 22 : 18}
            strokeDasharray={`${Math.max(0, len - 1.5)} ${c}`} strokeDashoffset={-starts[i]} className="transition-[stroke-width] duration-150"
            onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />;
        })}
        <g className="rotate-90" style={{ transformOrigin: "70px 70px" }}>
          <text x={70} y={68} textAnchor="middle" fontSize={20} fontWeight={600} fill="var(--color-text-primary)">{compact(focus ? focus.value : total)}</text>
          <text x={70} y={86} textAnchor="middle" fontSize={11} fill="var(--color-text-secondary)">{focus ? focus.label : centerLabel}</text>
        </g>
      </svg>
      <ul className="w-full min-w-0 space-y-1.5 text-sm">
        {items.map((it, i) => (
          <li key={it.label} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}
            className={`flex items-center gap-2 rounded-md px-1.5 py-0.5 transition-colors ${hover === i ? "bg-surface-app" : ""}`}>
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: it.color ?? CHART_COLORS[i % CHART_COLORS.length] }} />
            <span className="min-w-0 flex-1 truncate text-text-primary">{it.label}</span>
            <span className="tabular-nums text-text-secondary">{format(it.value)}</span>
            <span className="w-11 text-right text-xs font-semibold tabular-nums text-text-primary">{Math.round((100 * it.value) / total)} %</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Barras horizontales con etiqueta a la izquierda y valor a la derecha. La mejor barra va en Índigo; el resto, en Recuerdo. */
export function HBars({ items, format, summary }: { items: { label: string; value: number | null; note?: string }[]; format: (n: number) => string; summary: string }) {
  const shown = items.filter(i => i.value != null) as { label: string; value: number; note?: string }[];
  if (!shown.length) return <NoData />;
  const max = Math.max(...shown.map(i => i.value)) || 1;
  return (
    <ul role="img" aria-label={summary} className="space-y-2.5">
      {shown.map((it, i) => (
        <li key={it.label}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
            <span className="min-w-0 truncate font-medium text-text-primary">{it.label}{it.note && <span className="ml-1.5 font-normal text-text-secondary">{it.note}</span>}</span>
            <span className="shrink-0 font-semibold tabular-nums text-text-primary">{format(it.value)}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-app">
            <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${Math.max(2, (100 * it.value) / max)}%`, background: i === 0 ? "#3545D6" : "#7F96F9" }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Columnas verticales con la mejor resaltada y su valor encima. */
export function Columns({ items, format, summary }: { items: { label: string; value: number; note?: string }[]; format: (n: number) => string; summary: string }) {
  const max = Math.max(0, ...items.map(i => i.value));
  if (max <= 0) return <NoData />;
  const best = items.findIndex(i => i.value === max);
  return (
    <div role="img" aria-label={summary} className="flex h-44 items-end gap-1.5 sm:gap-2.5">
      {items.map((it, i) => (
        <div key={it.label} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5" title={`${it.label}: ${format(it.value)}${it.note ? ` · ${it.note}` : ""}`}>
          <span className={`text-xs font-semibold tabular-nums ${i === best ? "text-text-primary" : "text-text-secondary opacity-0 transition-opacity group-hover:opacity-100"}`}>{it.value ? format(it.value) : ""}</span>
          <div className="w-full max-w-10 rounded-t-md transition-[height] duration-500" style={{ height: `${Math.max(it.value ? 4 : 1, (100 * it.value) / max) * 0.78}%`, background: i === best ? "#3545D6" : it.value ? "#C3CCFB" : "var(--color-border-subtle)" }} />
          <span className={`w-full truncate text-center text-xs ${i === best ? "font-semibold text-text-primary" : "text-text-secondary"}`}>{it.label}</span>
        </div>
      ))}
    </div>
  );
}

/** Barra 100 % apilada con leyenda: cómo reacciona la gente (compartir, guardar, comentar). */
export function StackBar({ parts, summary }: { parts: { label: string; value: number; hint: string }[]; summary: string }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  if (total <= 0) return <NoData />;
  return (
    <div>
      <div role="img" aria-label={summary} className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full">
        {parts.map((p, i) => p.value > 0 && <div key={p.label} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${(100 * p.value) / total}%`, background: CHART_COLORS[i] }} />)}
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-3">
        {parts.map((p, i) => (
          <div key={p.label} className="min-w-0">
            <dt className="flex items-center gap-1.5 text-xs text-text-secondary"><span className="size-2 rounded-full" style={{ background: CHART_COLORS[i] }} />{p.label}</dt>
            <dd className="mt-0.5 text-lg font-semibold tabular-nums text-text-primary">{compact(p.value)}<span className="ml-1 text-xs font-medium text-text-secondary">{Math.round((100 * p.value) / total)} %</span></dd>
            <dd className="text-xs leading-tight text-text-secondary">{p.hint}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Mapa de calor: filas = franjas del día, columnas = días de la semana. Más oscuro = más vistas medias. */
export function Heatmap({ cells, days, bands, summary }: { cells: { day: number; band: number; count: number; avgViews: number }[]; days: readonly string[]; bands: readonly { label: string; range: string }[]; summary: string }) {
  const max = Math.max(0, ...cells.map(c => c.avgViews));
  if (max <= 0) return <NoData />;
  const best = cells.find(c => c.avgViews === max)!;
  return (
    <div role="img" aria-label={summary} className="min-w-0">
      <div className="grid grid-cols-[4.75rem_repeat(7,minmax(0,1fr))] gap-1">
        <span />
        {days.map(d => <span key={d} className="pb-1 text-center text-xs text-text-secondary">{d}</span>)}
        {bands.map((b, bi) => (
          <div key={b.label} className="contents">
            <span className="flex flex-col justify-center pr-1 text-xs leading-tight text-text-primary">{b.label}<span className="text-text-secondary">{b.range}</span></span>
            {days.map((d, di) => {
              const c = cells[bi * 7 + di];
              const t = c.avgViews / max;
              const isBest = c === best;
              return (
                <span key={d} title={c.count ? `${d}, ${b.label.toLowerCase()}: ${nf.format(c.avgViews)} vistas de media (${c.count} video${c.count === 1 ? "" : "s"})` : `${d}, ${b.label.toLowerCase()}: sin videos`}
                  className={`flex h-10 items-center justify-center rounded-md text-xs font-semibold tabular-nums transition-transform hover:scale-105 ${isBest ? "ring-2 ring-brand-lime ring-offset-1" : ""}`}
                  style={{ background: c.count ? `rgba(53,69,214,${(0.1 + 0.9 * t).toFixed(2)})` : "var(--color-surface-app)", color: t > 0.45 ? "#fff" : "var(--color-text-secondary-strong)" }}>
                  {c.count ? compact(c.avgViews) : ""}
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center justify-between gap-3 text-xs text-text-secondary">
        <span>Mejor hueco: <strong className="font-semibold text-text-primary">{days[best.day]}, {bands[best.band].label.toLowerCase()}</strong></span>
        <span className="flex items-center gap-1.5">Menos<span className="h-2 w-16 rounded-full" style={{ background: "linear-gradient(90deg, rgba(53,69,214,0.1), #3545D6)" }} />Más</span>
      </div>
    </div>
  );
}

/** Comparativa por plataforma: para cada medida, una barra por red con su valor medio por video. */
export function PlatformCompare({ rows, summary }: { rows: { platform: string; count: number; avgViews: number; avgReach: number; engagementPct: number | null }[]; summary: string }) {
  if (rows.length < 1) return <NoData />;
  const metrics = [
    { label: "Vistas por video", get: (r: (typeof rows)[number]) => r.avgViews, fmt: compact },
    { label: "Personas alcanzadas por video", get: (r: (typeof rows)[number]) => r.avgReach, fmt: compact },
    { label: "Tasa de interacción", get: (r: (typeof rows)[number]) => r.engagementPct ?? 0, fmt: (n: number) => `${n.toLocaleString("es-MX", { maximumFractionDigits: 2 })} %` },
  ];
  return (
    <div role="img" aria-label={summary} className="space-y-4">
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-secondary">
        {rows.map((r, i) => <span key={r.platform} className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: platformColor(r.platform, i) }} />{r.platform}<span className="tabular-nums">({r.count})</span></span>)}
      </div>
      {metrics.map(m => {
        const max = Math.max(0.0001, ...rows.map(m.get));
        return (
          <div key={m.label}>
            <p className="mb-1.5 text-xs font-medium text-text-primary">{m.label}</p>
            <div className="space-y-1">
              {rows.map((r, i) => (
                <div key={r.platform} className="flex items-center gap-2" title={`${r.platform}: ${m.fmt(m.get(r))}`}>
                  <div className="h-3 flex-1 overflow-hidden rounded-sm bg-surface-app">
                    <div className="h-full rounded-sm transition-[width] duration-500" style={{ width: `${Math.max(1.5, (100 * m.get(r)) / max)}%`, background: platformColor(r.platform, i) }} />
                  </div>
                  <span className="w-14 shrink-0 text-right text-xs font-semibold tabular-nums text-text-primary">{m.fmt(m.get(r))}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Dispersión: cada punto es un video. Derecha = llegó a más gente; arriba = enganchó más. Tamaño = vistas. */
export function Scatter({ points, summary, onOpen }: { points: { id: string; title: string; platform: string; x: number; y: number; size: number }[]; summary: string; onOpen?: (id: string) => void }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<string | null>(null);
  if (points.length < 2) return <NoData>Necesitas al menos 2 videos con alcance para ver este gráfico.</NoData>;
  const w = Math.max(width, 280), h = 240, left = 44, right = 12, top = 12, bottom = 30;
  const maxX = niceMax(Math.max(...points.map(p => p.x)));
  const maxY = niceMax(Math.max(...points.map(p => p.y)));
  const maxS = Math.max(1, ...points.map(p => p.size));
  const sx = (v: number) => left + (v / maxX) * (w - left - right);
  const sy = (v: number) => top + (h - top - bottom) - (v / maxY) * (h - top - bottom);
  const avgY = points.reduce((s, p) => s + p.y, 0) / points.length;
  const focus = points.find(p => p.id === hover);
  return (
    <div ref={ref} className="relative min-w-0">
      <svg width={w} height={h} role="img" aria-label={summary} className="block max-w-full">
        {[0, 0.5, 1].map(f => (
          <g key={f}>
            <line x1={left} x2={w - right} y1={sy(f * maxY)} y2={sy(f * maxY)} stroke="var(--color-border-subtle)" strokeDasharray={f ? "3 4" : undefined} />
            <text x={left - 8} y={sy(f * maxY) + 4} textAnchor="end" fontSize={11} fill="var(--color-text-secondary)">{(f * maxY).toLocaleString("es-MX", { maximumFractionDigits: 1 })} %</text>
            <text x={sx(f * maxX)} y={h - 12} textAnchor={f === 0 ? "start" : f === 1 ? "end" : "middle"} fontSize={11} fill="var(--color-text-secondary)">{compact(f * maxX)}</text>
          </g>
        ))}
        <line x1={left} x2={w - right} y1={sy(avgY)} y2={sy(avgY)} stroke="#3545D6" strokeDasharray="4 3" opacity={0.6} />
        <text x={w - right} y={sy(avgY) - 5} textAnchor="end" fontSize={11} fill="#3545D6">tu promedio</text>
        {points.map((p, i) => (
          <circle key={p.id} cx={sx(p.x)} cy={sy(p.y)} r={4 + 10 * Math.sqrt(p.size / maxS)} fill={platformColor(p.platform, i)} fillOpacity={hover && hover !== p.id ? 0.15 : 0.55}
            stroke={hover === p.id ? "#0B0B18" : "#fff"} strokeWidth={hover === p.id ? 2 : 1} className="cursor-pointer transition-[fill-opacity] duration-150"
            onMouseEnter={() => setHover(p.id)} onMouseLeave={() => setHover(null)} onClick={() => onOpen?.(p.id)} />
        ))}
      </svg>
      <p className="mt-1 flex justify-between text-xs text-text-secondary"><span>↑ Interacción</span><span>Personas alcanzadas →</span></p>
      {focus && (
        <div className="pointer-events-none absolute z-10 w-56 rounded-control border border-line bg-surface-elevated px-3 py-2 text-xs shadow-[0_8px_8px_rgba(11,11,24,0.10)]"
          style={{ left: Math.min(Math.max(0, sx(focus.x) - 112), w - 224), top: Math.max(0, sy(focus.y) - 92) }}>
          <p className="truncate font-semibold text-text-primary">{focus.title}</p>
          <p className="mt-1 text-text-secondary">{focus.platform} · {nf.format(focus.x)} alcanzadas · <span className="font-semibold text-text-primary">{focus.y.toFixed(2)} %</span></p>
          <p className="text-text-secondary">{nf.format(focus.size)} vistas{onOpen ? " · pulsa para abrir" : ""}</p>
        </div>
      )}
    </div>
  );
}
