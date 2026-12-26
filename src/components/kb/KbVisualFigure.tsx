"use client";

import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { describeKbVisual, type KbVisual } from "@/src/lib/kb-visual";
import { kbInk, kbScene, type KbInk, type KbScene } from "@/src/lib/kb-visual-scene";
import type { KbMarkdownThemeTokens } from "@/src/lib/kb-markdown-themes";

type Theme = Pick<KbMarkdownThemeTokens, "bg" | "text" | "link">;

function Scene({ scene, theme, label }: { scene: KbScene; theme: Theme; label: string }) {
  const ink = kbInk(theme);
  const paint = (color?: KbInk) => (color === undefined ? "none" : ink(color));
  return (
    <svg role="img" aria-label={label} width={scene.width} height={scene.height} viewBox={`0 0 ${scene.width} ${scene.height}`} className="block">
      {scene.shapes.map((shape, i) => {
        if (shape.kind === "text") {
          return <text key={i} x={shape.x} y={shape.y} fontSize={shape.size} fontWeight={shape.bold ? 600 : 400} textAnchor={shape.anchor} fill={ink("text")}>{shape.text}</text>;
        }
        if (shape.kind === "rect") return <rect key={i} x={shape.x} y={shape.y} width={shape.w} height={shape.h} rx={shape.r} fill={paint(shape.fill)} stroke={paint(shape.stroke)} strokeWidth={1.25} />;
        if (shape.kind === "circle") return <circle key={i} cx={shape.x} cy={shape.y} r={shape.r} fill={paint(shape.fill)} stroke={paint(shape.stroke)} strokeWidth={2} />;
        return <path key={i} d={`M${shape.points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join("L")}${shape.closed ? "Z" : ""}`} fill={paint(shape.fill)} stroke={paint(shape.stroke)} strokeWidth={shape.width} strokeLinejoin="round" strokeLinecap="round" />;
      })}
    </svg>
  );
}

/** Un gráfico o un diagrama, dibujado al ancho que tiene. Quien lo edita ve «Editar»; quien lo lee, los datos en una tabla. */
export function KbVisualFigure({ visual, theme, onEdit }: { visual: KbVisual; theme: Theme; onEdit?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [width, setWidth] = useState(0);
  const [asTable, setAsTable] = useState(false);
  const [near, setNear] = useState<number | null>(null);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const measure = () => setWidth(Math.floor(element.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const scene = useMemo(() => kbScene(visual, width || 640), [visual, width]);
  const chart = visual.kind === "chart" ? visual : null;
  const spots = scene.spots;
  const row = near === null || !chart ? null : chart.rows[near];

  return (
    <figure className="kb-visual" aria-labelledby={chart?.title ? titleId : undefined}>
      {chart?.title && <figcaption id={titleId}>{chart.title}</figcaption>}
      {/* El hueco del valor señalado existe siempre: así el dibujo no salta. */}
      {spots && !asTable && <p className="kb-visual__near" aria-hidden="true">{row ? <>{row.label}: <strong>{row.value}</strong></> : "\u00A0"}</p>}
      <div
        ref={box}
        className="kb-visual__draw"
        {...(scene.width > width && width > 0 && !asTable ? { tabIndex: 0, role: "region", "aria-label": "Diagrama" } : {})}
        onPointerMove={(event) => {
          if (!spots || asTable) return;
          const x = event.clientX - event.currentTarget.getBoundingClientRect().left;
          setNear(spots.reduce((best, spot, i) => (Math.abs(spot.x - x) < Math.abs(spots[best].x - x) ? i : best), 0));
        }}
        onPointerLeave={() => setNear(null)}
      >
        {asTable && chart ? (
          <table>
            <thead><tr><th scope="col">{chart.head[0] || "Nombre"}</th><th scope="col" className="kb-visual__number">{chart.head[1] || "Valor"}</th></tr></thead>
            <tbody>{chart.rows.map(({ label, value }, i) => <tr key={i}><td>{label}</td><td className="kb-visual__number">{value}</td></tr>)}</tbody>
          </table>
        ) : (
          <div className="relative" style={{ width: scene.width }}>
            <Scene scene={scene} theme={theme} label={describeKbVisual(visual)} />
            {spots && near !== null && spots[near] && <span aria-hidden="true" className="kb-visual__spot" style={{ left: spots[near].x, top: spots[near].y }} />}
          </div>
        )}
      </div>
      {onEdit ? (
        <button type="button" className="kb-visual__action" onClick={onEdit}>Editar {chart ? "gráfico" : "diagrama"}</button>
      ) : chart && (
        <button type="button" className="kb-visual__action" onClick={() => setAsTable((on) => !on)}>{asTable ? "Ver gráfico" : "Ver datos"}</button>
      )}
    </figure>
  );
}
