// Ranking de publicaciones medidas (entrega 1 de Contenido conectado). Puro: sin red ni base de datos.
// @ts-expect-error Node runner requires an explicit extension.
import { engagement, type PostNumbers } from "./metrics-rules.ts";

export type RankRow = PostNumbers & {
  id: string;
  /** Id de la publicación en la red. */
  externalId: string;
  network: string;
  mediaType: string;
  permalink: string | null;
  caption: string | null;
  thumbnailUrl: string | null;
  publishedAt: Date;
  accountName: string;
  /** Pieza del calendario si la publicación salió del CRM; `null` = «fuera del CRM». */
  contentItemId: string | null;
};
export const SORT_KEYS = ["views", "reach", "likes", "comments", "saves", "shares", "engagement", "date"] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export const isSortKey = (v: unknown): v is SortKey => typeof v === "string" && (SORT_KEYS as readonly string[]).includes(v);
export const SORT_LABEL: Record<SortKey, string> = { views: "Vistas", reach: "Alcance", likes: "Me gusta", comments: "Comentarios", saves: "Guardados", shares: "Compartidos", engagement: "Interacción", date: "Fecha" };

const valueOf = (r: RankRow, k: SortKey): number | null => (k === "engagement" ? engagement(r) : k === "date" ? r.publishedAt.getTime() : r[k]);

/** Mayor primero. Lo que no tiene dato (`null`) va al final: nunca se ordena como si fuera 0. */
export function rank(rows: RankRow[], key: SortKey, limit = 50): RankRow[] {
  return rows
    .map((r, i) => ({ r, i, v: valueOf(r, key) }))
    .sort((a, b) => (a.v === null ? 1 : 0) - (b.v === null ? 1 : 0) || (b.v ?? 0) - (a.v ?? 0) || a.i - b.i)
    .slice(0, Math.max(0, limit))
    .map((x) => x.r);
}

/** Texto de una celda: «—» cuando la red no entregó el dato. */
export const cell = (n: number | null): string => (n === null ? "—" : n.toLocaleString("es-MX"));
export const pct = (n: number | null): string => (n === null ? "—" : `${n.toLocaleString("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} %`);
