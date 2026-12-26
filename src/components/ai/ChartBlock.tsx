"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { Button } from "@/src/components/ui";
import { axisTicks, lineSegments, visibleLabels } from "@/src/lib/assistant-chart-math";
import motion from "./chart-block.module.css";
import { DATASETS, formatValue, isEmptyChart, parseChartBlock, parseChartData, sharesOf, type ChartData, type ChartForm, type ChartPoint, type DatasetId } from "@/src/lib/assistant-datasets";

// El mismo gráfico se dibuja en el chat y en pantalla completa: se pide una vez por minuto. La clave lleva la
// organización: al cambiar de una a otra nunca se enseñan los números de la anterior.
const FRESH_MS = 60_000;
/** Pasado esto se dice que falló y se ofrece «Reintentar», en vez de cargar para siempre. */
const LOAD_TIMEOUT_MS = 15_000;
type Loaded = { ok: true; data: ChartData } | { ok: false; reason: "permiso" | "fallo" };
const cache = new Map<string, { at: number; value: Promise<Loaded> }>();

async function requestChart(dataset: DatasetId): Promise<Loaded> {
  try {
    const res = await fetch(`/api/assistant/charts?dataset=${dataset}`, { cache: "no-store", signal: AbortSignal.timeout(LOAD_TIMEOUT_MS) });
    if (res.status === 403) return { ok: false, reason: "permiso" };
    const data = res.ok ? parseChartData(await res.json()) : null;
    return data ? { ok: true, data } : { ok: false, reason: "fallo" };
  } catch {
    return { ok: false, reason: "fallo" };
  }
}

function loadChart(orgId: string, dataset: DatasetId): Promise<Loaded> {
  const key = `${orgId}:${dataset}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < FRESH_MS) return hit.value;
  const value = requestChart(dataset);
  cache.set(key, { at: Date.now(), value });
  // Un fallo no se recuerda: «Reintentar» vuelve a pedirlo.
  void value.then((r) => { if (!r.ok) cache.delete(key); });
  return value;
}

const FRAME = "my-4 rounded-surface border border-line bg-surface-elevated p-4 text-text-primary";

/**
 * Un bloque ```chart de la IA. La IA solo nombra la serie; los números llegan del servidor con los permisos de la
 * sesión. Un bloque roto o una serie que no existe se queda en un aviso corto, nunca en código ni en un error.
 */
export function ChartBlock({ raw, streaming }: { raw: string; streaming?: boolean }) {
  const request = parseChartBlock(raw);
  if (!request) {
    return (
      <p role="status" className="my-3 text-sm text-text-secondary-strong">
        {streaming ? "Preparando el gráfico…" : "No pude preparar este gráfico. Pídemelo de nuevo con otras palabras."}
      </p>
    );
  }
  return <ChartCard key={request.dataset} dataset={request.dataset} form={request.form} />;
}

function ChartCard({ dataset, form }: { dataset: DatasetId; form: ChartForm }) {
  const { data: session, status } = useSession();
  const orgId = session?.currentOrganizationId ?? "";
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ key: string; value: Loaded } | null>(null);
  const [asTable, setAsTable] = useState(false);
  const titleId = useId();
  const key = `${orgId}:${dataset}:${attempt}`;

  useEffect(() => {
    if (!orgId) return;
    let live = true;
    void loadChart(orgId, dataset).then((value) => { if (live) setResult({ key, value }); });
    return () => { live = false; };
  }, [orgId, dataset, key]);

  // Con la sesión ya leída y sin organización no hay nada que pedir: se dice, no se carga para siempre.
  const loaded: Loaded | null = result?.key === key ? result.value : status !== "loading" && !orgId ? { ok: false, reason: "fallo" } : null;
  const title = DATASETS[dataset].title;

  if (!loaded) {
    return (
      <div className={FRAME} role="status" aria-label={`Cargando «${title}»`}>
        <p className="text-sm font-semibold">{title}</p>
        <ChartSkeleton form={form} />
      </div>
    );
  }
  if (!loaded.ok) {
    return (
      <div className={FRAME} role="status">
        <p className="text-sm font-semibold">{title}</p>
        <p className="mt-1 text-sm text-text-secondary-strong">
          {loaded.reason === "permiso" ? "No tienes permiso para ver estos datos." : "No se pudieron cargar los datos del gráfico."}
        </p>
        {loaded.reason === "fallo" && (
          <Button variant="secondary" className="mt-3" onClick={() => setAttempt((n) => n + 1)}>Reintentar</Button>
        )}
      </div>
    );
  }

  const { data } = loaded;
  const empty = isEmptyChart(data);
  return (
    <figure className={`${FRAME} pb-1.5!`} aria-labelledby={titleId}>
      <figcaption className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <span className="min-w-0">
          <span id={titleId} className="block text-sm font-semibold">{data.title}</span>
          {data.scope && <span className="block text-xs text-text-secondary-strong">{data.scope}</span>}
        </span>
        {data.headline && !empty && (
          <span className="sm:text-right">
            <span className="block text-lg font-semibold leading-tight tabular-nums">{data.headline.value}</span>
            <span className="block text-xs text-text-secondary-strong">{data.headline.label}</span>
          </span>
        )}
      </figcaption>
      {empty ? (
        <p className="mt-3 text-sm text-text-secondary-strong">Todavía no hay datos para este gráfico.</p>
      ) : (
        <>
          <div className="mt-4">
            {asTable ? <ChartTable data={data} form={form} /> : form === "linea" ? <LineChart data={data} /> : <BarRows data={data} form={form} />}
          </div>
          {data.note && <p className="mt-3 text-xs text-text-secondary-strong">{data.note}</p>}
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-text-secondary-strong">{asOf(data.generatedAt)}</span>
            <Button variant="ghost" size="sm" className="-mr-3" onClick={() => setAsTable((v) => !v)}>
              {asTable ? "Ver gráfico" : "Ver tabla"}
            </Button>
          </div>
        </>
      )}
    </figure>
  );
}

/** El hueco del gráfico con su misma forma y casi su mismo alto, para que el texto de abajo no salte al llegar. */
function ChartSkeleton({ form }: { form: ChartForm }) {
  const tint = "bg-[color-mix(in_srgb,var(--color-text-primary)_10%,transparent)]";
  if (form === "linea") {
    return (
      <div aria-hidden="true" className="mt-14 mb-14 flex h-44 flex-col justify-between pb-6 motion-safe:animate-pulse">
        {[0, 1, 2].map((i) => <span key={i} className={`block h-px w-full ${tint}`} />)}
      </div>
    );
  }
  return (
    <div aria-hidden="true" className="mt-8 mb-12 flex flex-col gap-5 motion-safe:animate-pulse">
      {["w-full", "w-3/5", "w-2/5"].map((w) => (
        <span key={w} className="block">
          <span className={`block h-3 w-24 rounded-[4px] ${tint}`} />
          <span className={`mt-2 block h-2.5 rounded-r-[4px] ${w} ${tint}`} />
        </span>
      ))}
    </div>
  );
}

/** Un chat viejo enseña los números de hoy, no los del día en que se escribió: se dice siempre. */
function asOf(iso: string): string {
  const at = new Date(iso);
  if (!iso || Number.isNaN(at.getTime())) return "Datos de ahora";
  return `Datos de tu CRM a las ${at.toLocaleTimeString("es-MX", { hour: "2-digit", minute: "2-digit", hour12: false })} de hoy`;
}

/** Barras horizontales: el nombre se lee completo y el número va escrito al lado, así no depende del color ni del cursor. */
function BarRows({ data, form }: { data: ChartData; form: ChartForm }) {
  const shares = form === "porcentaje" ? sharesOf(data.points) : null;
  const top = form === "avance" ? 100 : Math.max(...data.points.map((p) => p.value ?? 0));
  const track = form !== "barras";
  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {data.points.map((p, i) => {
        const width = shares ? shares[i] : top > 0 ? ((p.value ?? 0) / top) * 100 : 0;
        return (
          <li key={`${p.label}-${i}`} className="m-0">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 break-words">
                {p.label}
                {p.detail && <span className="text-xs text-text-secondary-strong"> · {p.detail}</span>}
              </span>
              <span className="shrink-0 font-semibold tabular-nums">
                {shares ? `${shares[i]} %` : formatValue(p.value, data.unit, data.currency)}
                {shares && <span className="font-normal text-text-secondary-strong"> · {formatValue(p.value, data.unit, data.currency)}</span>}
              </span>
            </div>
            <div aria-hidden="true" className={`mt-1 h-2.5 overflow-hidden rounded-r-[4px] ${track ? "bg-[color-mix(in_srgb,var(--color-text-primary)_8%,transparent)]" : ""}`}>
              {/* Un valor mayor que cero siempre deja una marca visible. */}
              <div className={`h-full rounded-r-[4px] bg-action-ink ${motion.bar}`} style={{ width: `${Math.min(100, width)}%`, minWidth: p.value ? 3 : 0 }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const H = 176;
const PAD = { top: 10, right: 12, bottom: 24, left: 44 };
const compact = new Intl.NumberFormat("es-MX", { notation: "compact", maximumFractionDigits: 1 });

/** Línea en el tiempo. Al pasar el cursor o el dedo, la línea de arriba dice el valor de ese punto. */
function LineChart({ data }: { data: ChartData }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { points } = data;
  const ticks = data.unit === "porcentaje" ? [0, 50, 100] : axisTicks(Math.max(...points.map((p) => p.value ?? 0)));
  const top = ticks[ticks.length - 1];
  const inner = Math.max(0, width - PAD.left - PAD.right);
  const x = (i: number) => PAD.left + (points.length > 1 ? (i / (points.length - 1)) * inner : inner / 2);
  const y = (v: number) => PAD.top + (1 - v / top) * (H - PAD.top - PAD.bottom);
  const spots = points.map((p, i) => ({ x: x(i), y: p.value === null ? null : y(p.value) }));
  const labels = visibleLabels(points.length, inner);
  const shown = hover ?? points.length - 1;
  const say = (p: ChartPoint) => `${p.label}: ${formatValue(p.value, data.unit, data.currency)}${p.detail ? ` · ${p.detail}` : ""}`;
  const pick = (e: React.PointerEvent<SVGSVGElement>) => {
    const at = e.clientX - e.currentTarget.getBoundingClientRect().left - PAD.left;
    setHover(Math.max(0, Math.min(points.length - 1, Math.round((at / Math.max(1, inner)) * (points.length - 1)))));
  };

  return (
    <div ref={box}>
      <p className="mb-1 text-sm" aria-hidden="true">
        {points[shown].label}: <span className="font-semibold tabular-nums">{formatValue(points[shown].value, data.unit, data.currency)}</span>
        {points[shown].detail && <span className="text-xs text-text-secondary-strong"> · {points[shown].detail}</span>}
      </p>
      {/* El alto se reserva antes de medir para que el chat no salte. */}
      <div style={{ height: H }}>
        {width > 0 && (
          <svg role="img" aria-label={`${data.title}. ${points.map(say).join("; ")}`} width={width} height={H} className="block touch-pan-y" onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setHover(null)}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth={1} />
                <text x={PAD.left - 8} y={y(t) + 4} textAnchor="end" fontSize={12} fill="var(--color-text-secondary-strong)" className="tabular-nums">
                  {data.unit === "porcentaje" ? `${t} %` : compact.format(t)}
                </text>
              </g>
            ))}
            {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={PAD.top} y2={H - PAD.bottom} stroke="var(--color-control)" strokeWidth={1} />}
            {lineSegments(spots).map((d, i) => (
              <path key={i} d={d} pathLength={1} className={motion.line} fill="none" stroke="var(--color-action-ink)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            ))}
            {spots.map((s, i) => s.y === null ? null : (
              <circle key={points[i].label + i} className={motion.dot} cx={s.x} cy={s.y} r={i === shown ? 6 : 4} fill="var(--color-action-ink)" stroke="var(--color-surface-elevated)" strokeWidth={2} />
            ))}
            {points.map((p, i) => labels.has(i) && (
              <text key={p.label + i} x={x(i)} y={H - 6} textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"} fontSize={12} fill="var(--color-text-secondary-strong)">{p.label}</text>
            ))}
          </svg>
        )}
      </div>
    </div>
  );
}

function ChartTable({ data, form }: { data: ChartData; form: ChartForm }) {
  const shares = form === "porcentaje" ? sharesOf(data.points) : null;
  const details = data.points.some((p) => p.detail);
  const head = "border-b border-line py-2 text-xs font-semibold text-text-secondary-strong";
  const cell = "border-b border-line py-2 text-sm align-top";
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse" aria-label={data.title}>
        <thead>
          <tr>
            <th scope="col" className={`${head} text-left`}>{form === "linea" ? "Periodo" : "Concepto"}</th>
            {details && <th scope="col" className={`${head} px-3 text-left`}>Detalle</th>}
            <th scope="col" className={`${head} text-right`}>{data.unit === "dinero" ? "Importe" : data.unit === "porcentaje" ? "Porcentaje" : "Cantidad"}</th>
            {shares && <th scope="col" className={`${head} pl-3 text-right`}>Parte</th>}
          </tr>
        </thead>
        <tbody>
          {data.points.map((p, i) => (
            <tr key={`${p.label}-${i}`}>
              <th scope="row" className={`${cell} text-left font-normal`}>{p.label}</th>
              {details && <td className={`${cell} px-3 text-text-secondary-strong`}>{p.detail ?? "—"}</td>}
              <td className={`${cell} whitespace-nowrap text-right tabular-nums`}>{formatValue(p.value, data.unit, data.currency)}</td>
              {shares && <td className={`${cell} whitespace-nowrap pl-3 text-right tabular-nums`}>{shares[i]} %</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
