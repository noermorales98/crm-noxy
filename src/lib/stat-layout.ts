export type StatLayout = {
  /** Columnas de la franja desde `lg`. */
  lgCols: number;
  /** Columnas que ocupa cada cifra en la rejilla de 2 columnas (móvil). */
  baseSpans: number[];
  /** Columnas que ocupa cada cifra en la rejilla de `lgCols` columnas. */
  lgSpans: number[];
};

/** Columnas en escritorio: 1–4 cifras en una fila; 5 en una fila; 6 como 3×2; más, de 4 en 4. */
function lgColumns(count: number): number {
  if (count <= 4) return Math.max(1, count);
  if (count === 5) return 5;
  if (count === 6) return 3;
  return 4;
}

/** Todas ocupan una columna salvo la última, que se estira para llenar la fila y no dejar celdas vacías. */
function spansFor(count: number, cols: number): number[] {
  const spans = Array<number>(count).fill(1);
  const remainder = count % cols;
  if (count > 0 && remainder !== 0) spans[count - 1] = cols - remainder + 1;
  return spans;
}

/** Reparto de la franja de cifras: columnas y anchos para que cada fila quede llena en móvil y en escritorio. */
export function statLayout(count: number): StatLayout {
  const lgCols = lgColumns(count);
  return { lgCols, baseSpans: spansFor(count, 2), lgSpans: spansFor(count, lgCols) };
}
