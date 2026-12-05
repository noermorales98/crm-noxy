// Geometría de los gráficos del reporte. Pura: la usan las gráficas SVG de la pantalla y el PDF, para que ambos digan lo mismo.

export type Box = { w: number; h: number; left: number; right: number; top: number; bottom: number };
export type Series = { key: string; points: { day: string; value: number }[] };
export type Tick = { value: number; pos: number; label: string };

/** Marcas «redondas» (1, 2, 5 × 10ⁿ) que cubren [min, max]. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0];
  if (min === max) return [min - 1, min, min + 1].map((v) => Math.round(v));
  const raw = (max - min) / Math.max(1, count - 1);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const start = Math.floor(min / step) * step;
  const out: number[] = [];
  for (let v = start; v < max + step; v += step) {
    out.push(Math.round(v * 1e6) / 1e6);
    if (v >= max) break;
  }
  return out;
}

export const compact = (n: number): string => (Math.abs(n) >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")} M` : Math.abs(n) >= 10_000 ? `${Math.round(n / 1000)} k` : Math.abs(n) >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")} k` : String(Math.round(n)));

const t = (day: string) => Date.parse(`${day}T00:00:00Z`);

/** Líneas en un plano: x proporcional al tiempo, y entre las marcas redondas que cubren los datos. */
export function lineGeometry(series: Series[], box: Box, opts: { zeroBased?: boolean } = {}) {
  const all = series.flatMap((s) => s.points);
  if (all.length === 0) return null;
  const times = all.map((p) => t(p.day));
  const t0 = Math.min(...times);
  const t1 = Math.max(...times);
  const values = all.map((p) => p.value);
  // Con base en cero y todo en 0 el eje es 0..1 (nunca valores negativos).
  const ticks = opts.zeroBased ? niceTicks(0, Math.max(...values, 1)) : niceTicks(Math.min(...values), Math.max(...values));
  const y0 = ticks[0];
  const y1 = ticks[ticks.length - 1];
  const iw = box.w - box.left - box.right;
  const ih = box.h - box.top - box.bottom;
  const x = (day: string) => box.left + (t1 === t0 ? iw / 2 : ((t(day) - t0) / (t1 - t0)) * iw);
  const y = (v: number) => box.top + ih - (y1 === y0 ? ih / 2 : ((v - y0) / (y1 - y0)) * ih);
  const r = (n: number) => Math.round(n * 10) / 10;
  return {
    yTicks: ticks.map((v): Tick => ({ value: v, pos: r(y(v)), label: compact(v) })),
    xTicks: [all.find((p) => t(p.day) === t0), all.find((p) => t(p.day) === t1)].filter((p, i, a): p is { day: string; value: number } => !!p && a.findIndex((q) => q?.day === p.day) === i).map((p): Tick => ({ value: t(p.day), pos: r(x(p.day)), label: p.day.slice(5).split("-").reverse().join("/") })),
    lines: series.filter((s) => s.points.length > 0).map((s) => {
      const pts = [...s.points].sort((a, b) => t(a.day) - t(b.day)).map((p) => ({ x: r(x(p.day)), y: r(y(p.value)), value: p.value }));
      return { key: s.key, d: pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x} ${p.y}`).join(" "), points: pts, last: pts[pts.length - 1] };
    }),
  };
}

/** Barras horizontales. Lo que no tiene dato (`null`) no se dibuja como barra de 0: se omite. */
export function barGeometry(items: { label: string; value: number | null }[], box: Box) {
  const present = items.filter((i): i is { label: string; value: number } => i.value !== null);
  if (present.length === 0) return null;
  const max = Math.max(...present.map((i) => i.value), 1);
  const iw = box.w - box.left - box.right;
  const rowH = (box.h - box.top - box.bottom) / present.length;
  return present.map((i, n) => ({ label: i.label, value: i.value, x: box.left, y: Math.round((box.top + n * rowH + rowH * 0.18) * 10) / 10, w: Math.max(2, Math.round((i.value / max) * iw * 10) / 10), h: Math.round(rowH * 0.64 * 10) / 10 }));
}
