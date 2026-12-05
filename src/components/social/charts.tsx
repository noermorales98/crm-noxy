import { barGeometry, lineGeometry, type Box, type Series } from "@/src/lib/social/chart-geometry";

// Gráficos SVG del reporte. Usan los colores del CRM; las redes se distinguen también por el trazo y por una etiqueta directa
// (no solo por color). Cada gráfico lleva un resumen en texto para lectores de pantalla.
const STYLE: Record<string, { stroke: string; dash?: string }> = {
  INSTAGRAM: { stroke: "var(--color-action-primary)" },
  FACEBOOK: { stroke: "var(--color-text-secondary-strong)", dash: "5 4" },
};
const FALLBACK = { stroke: "var(--color-brand-gray)" };
const BOX: Box = { w: 640, h: 200, left: 44, right: 78, top: 12, bottom: 26 };

export function LineChart({ title, series, labels, summary, zeroBased }: { title: string; series: Series[]; labels: Record<string, string>; summary: string; zeroBased?: boolean }) {
  const g = lineGeometry(series, BOX, { zeroBased });
  if (!g) return <p className="px-1 py-6 text-center text-sm text-text-secondary">Sin datos en este periodo.</p>;
  return (
    <figure className="min-w-0">
      <figcaption className="mb-1 text-sm font-semibold text-text-primary">{title}</figcaption>
      <svg viewBox={`0 0 ${BOX.w} ${BOX.h}`} role="img" aria-label={`${title}. ${summary}`} className="h-auto w-full">
        {g.yTicks.map((t) => (
          <g key={t.value}>
            <line x1={BOX.left} x2={BOX.w - BOX.right} y1={t.pos} y2={t.pos} stroke="var(--color-border-subtle)" strokeWidth={1} />
            <text x={BOX.left - 6} y={t.pos + 4} textAnchor="end" fontSize={11} fill="var(--color-text-secondary)">{t.label}</text>
          </g>
        ))}
        {g.xTicks.map((t, i) => (
          <text key={t.value} x={t.pos} y={BOX.h - 6} textAnchor={g.xTicks.length > 1 ? (i === 0 ? "start" : "end") : "middle"} fontSize={11} fill="var(--color-text-secondary)">{t.label}</text>
        ))}
        {g.lines.map((l) => {
          const st = STYLE[l.key] ?? FALLBACK;
          return (
            <g key={l.key}>
              {l.points.length > 1 && <path d={l.d} fill="none" stroke={st.stroke} strokeWidth={2} strokeDasharray={st.dash} strokeLinejoin="round" strokeLinecap="round" />}
              <circle cx={l.last.x} cy={l.last.y} r={3.5} fill={st.stroke} />
              <text x={l.last.x + 7} y={l.last.y + 4} fontSize={11} fontWeight={600} fill="var(--color-text-primary)">{labels[l.key] ?? l.key}</text>
            </g>
          );
        })}
      </svg>
    </figure>
  );
}

export function BarChart({ title, items, summary }: { title: string; items: { label: string; value: number | null }[]; summary: string }) {
  const shown = items.filter((i) => i.value !== null).length;
  const box: Box = { w: 640, h: Math.max(60, shown * 34 + 16), left: 210, right: 60, top: 8, bottom: 8 };
  const g = barGeometry(items, box);
  if (!g) return <p className="px-1 py-6 text-center text-sm text-text-secondary">Sin datos en este periodo.</p>;
  return (
    <figure className="min-w-0">
      <figcaption className="mb-1 text-sm font-semibold text-text-primary">{title}</figcaption>
      <svg viewBox={`0 0 ${box.w} ${box.h}`} role="img" aria-label={`${title}. ${summary}`} className="h-auto w-full">
        {g.map((b) => (
          <g key={b.label}>
            <text x={box.left - 8} y={b.y + b.h / 2 + 4} textAnchor="end" fontSize={12} fill="var(--color-text-primary)">{b.label}</text>
            <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={4} fill="var(--color-action-primary)" />
            <text x={b.x + b.w + 6} y={b.y + b.h / 2 + 4} fontSize={12} fontWeight={600} fill="var(--color-text-primary)">{b.value.toLocaleString("es-MX")}</text>
          </g>
        ))}
      </svg>
    </figure>
  );
}
