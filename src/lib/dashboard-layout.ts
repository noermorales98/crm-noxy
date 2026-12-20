/** Reparto de los widgets de Inicio entre cifras (franja) y el resto. */
export type StatKindMap = Record<string, { kind?: "stat" }>;

/** Separa los ids en cifras y resto conservando el orden relativo; descarta ids desconocidos. */
export function splitWidgets(ids: string[], map: StatKindMap): { stats: string[]; others: string[] } {
  const stats: string[] = [];
  const others: string[] = [];
  for (const id of ids) {
    const def = map[id];
    if (!def) continue;
    (def.kind === "stat" ? stats : others).push(id);
  }
  return { stats, others };
}

/** Vuelve a juntar: primero las cifras, luego el resto. */
export function mergeWidgets(stats: string[], others: string[]): string[] {
  return [...stats, ...others];
}

export type WidgetGroup = "stats" | "others";

/** Mueve un widget dentro de su grupo (de `from` a `to`, índices del grupo) y devuelve la lista completa. */
export function reorderInGroup(
  ids: string[],
  map: StatKindMap,
  group: WidgetGroup,
  from: number,
  to: number,
): string[] {
  const { stats, others } = splitWidgets(ids, map);
  const list = group === "stats" ? stats : others;
  if (from >= 0 && from < list.length && to >= 0 && to < list.length) {
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
  }
  return mergeWidgets(stats, others);
}

/** Mueve un widget una posición (delta -1 sube, +1 baja) dentro de su grupo; en los extremos no hace nada. */
export function moveInGroup(ids: string[], map: StatKindMap, group: WidgetGroup, index: number, delta: -1 | 1): string[] {
  return reorderInGroup(ids, map, group, index, index + delta);
}

/** Repone `id` en su puesto original (o al final si la lista ya es más corta); no duplica. */
export function restoreAt(ids: string[], id: string, index: number): string[] {
  if (ids.includes(id)) return [...ids];
  const next = [...ids];
  next.splice(Math.max(0, Math.min(index, next.length)), 0, id);
  return next;
}

/** Mueve el elemento de `index` un puesto (delta -1 sube, +1 baja) en una lista plana; en los extremos no hace nada. */
export function moveId(ids: string[], index: number, delta: -1 | 1): string[] {
  const to = index + delta;
  if (index < 0 || index >= ids.length || to < 0 || to >= ids.length) return [...ids];
  const next = [...ids];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

export type SpanSize = "sm" | "md" | "lg";

/** Cuántas columnas ocupa cada tamaño: en 2 columnas (móvil) y en 4 (desde xl). */
const BASE_SPAN: Record<SpanSize, number> = { sm: 1, md: 2, lg: 2 };
const XL_SPAN: Record<SpanSize, number> = { sm: 1, md: 2, lg: 4 };

/** Coloca las tarjetas fila a fila; la que precede a un hueco (o cierra la última fila) se estira para llenarlo. */
function fillRows(spans: number[], cols: number): number[] {
  const out = spans.map((s) => Math.min(s, cols));
  let used = 0;
  let last = -1;
  out.forEach((s, i) => {
    if (used + s > cols) {
      if (used < cols && last >= 0) out[last] += cols - used;
      used = 0;
    }
    used += s;
    last = i;
    if (used === cols) used = 0;
  });
  if (used > 0 && used < cols && last >= 0) out[last] += cols - used;
  return out;
}

/** Reparto de columnas de la rejilla de widgets, sin huecos (F24): `base` para 2 columnas y `xl` para 4. */
export function widgetSpans(sizes: SpanSize[]): { base: number[]; xl: number[] } {
  return { base: fillRows(sizes.map((z) => BASE_SPAN[z]), 2), xl: fillRows(sizes.map((z) => XL_SPAN[z]), 4) };
}
