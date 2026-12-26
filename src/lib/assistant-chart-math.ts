// Geometría de los gráficos del asistente. Pura, sin React.

/** Tope y marcas «redondas» del eje: 0, 5k, 10k… Siempre empieza en cero para no exagerar las diferencias. */
export function axisTicks(max: number, count = 3): number[] {
  if (!Number.isFinite(max) || max <= 0) return [0, 1];
  const raw = max / count;
  const base = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * base).find((s) => s >= raw - 1e-9)!;
  const ticks = [0];
  while (ticks[ticks.length - 1] < max - 1e-9) ticks.push(Number((ticks.length * step).toPrecision(12)));
  return ticks;
}

/** Trazos de la línea. Un mes sin dato corta la línea en vez de caer a cero. */
export function lineSegments(points: readonly { x: number; y: number | null }[]): string[] {
  const out: string[] = [];
  let run: string[] = [];
  const close = () => {
    if (run.length > 1) out.push(`M${run.join("L")}`);
    run = [];
  };
  for (const p of points) {
    if (p.y === null) close();
    else run.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`);
  }
  close();
  return out;
}

/** Qué etiquetas del eje caben sin encimarse; la última siempre se ve. */
export function visibleLabels(count: number, width: number, minGap = 48): Set<number> {
  const every = Math.max(1, Math.ceil(count / Math.max(1, Math.floor(width / minGap))));
  const out = new Set<number>();
  for (let i = count - 1; i >= 0; i -= every) out.add(i);
  return out;
}

const NUMERIC = /^[-+]?\s*(?:[A-Z]{3}\s*)?\$?\s*\d[\d.,\s]*(?:%|[A-Z]{3})?$/;

/** Una columna de cantidades se alinea a la derecha. Las celdas vacías o con guion no cuentan. */
export function isNumericColumn(rows: readonly (readonly unknown[])[], column: number): boolean {
  const cells = rows.map((r) => String(r?.[column] ?? "").trim()).filter((c) => c && c !== "—" && c !== "-");
  return cells.length > 0 && cells.every((c) => NUMERIC.test(c));
}
