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
