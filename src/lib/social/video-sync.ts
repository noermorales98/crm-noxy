// «Videos registrados» ↔ Estadísticas de redes. Reglas puras: sin red ni base de datos.

const DAY_MS = 86_400_000;
const CANCUN_OFFSET_MS = 5 * 3_600_000; // sin horario de verano: siempre UTC−5

/** Solo los videos entran a «Videos registrados» (los Reels son videos). Fotos y carruseles se quedan en el ranking de redes. */
export function isVideoType(mediaType: string): boolean {
  const t = mediaType.toUpperCase();
  return t === "REEL" || t === "VIDEO";
}

export const PLATFORM_LABEL: Record<string, string> = { INSTAGRAM: "Instagram", FACEBOOK: "Facebook" };

/** Título del video: primera línea del texto, con tope; sin texto, «Reel del dd/mm/aaaa». */
export function videoTitle(caption: string | null, publishedAt: Date, mediaType: string): string {
  const first = (caption ?? "").split(/\r?\n/).map((l) => l.trim()).find((l) => l.length > 0);
  if (first) return first.length > 120 ? `${first.slice(0, 117)}…` : first;
  const d = new Date(publishedAt.getTime() - CANCUN_OFFSET_MS).toISOString().slice(0, 10).split("-").reverse().join("/");
  return `${mediaType.toUpperCase() === "REEL" ? "Reel" : "Video"} del ${d}`;
}

const cancunDay = (d: Date) => Math.floor((d.getTime() - CANCUN_OFFSET_MS) / DAY_MS);

export type ManualCandidate = { id: string; platform: string; publishedAt: Date | null };
/**
 * Video registrado a mano que corresponde a una publicación medida: misma red y mismo día (hora de Cancún).
 * Solo si hay EXACTAMENTE uno; con dos o más no se adivina (se crea una fila nueva) para no mezclar videos distintos.
 */
export function pickManualMatch(candidates: ManualCandidate[], network: string, publishedAt: Date): string | null {
  const label = (PLATFORM_LABEL[network] ?? network).toLowerCase();
  const hits = candidates.filter((c) => c.publishedAt !== null && c.platform.trim().toLowerCase() === label && cancunDay(c.publishedAt) === cancunDay(publishedAt));
  return hits.length === 1 ? hits[0].id : null;
}

type Nums = { views: number | null; reach: number | null; shares: number | null; saves: number | null; comments: number | null };
/** Números en vivo sobre los del video: lo que la red entregó manda; lo que no entregó conserva lo que ya tenía el video. */
export function mergeLive<T extends Nums>(video: T, live: Nums | null | undefined): T {
  if (!live) return video;
  const pick = (a: number | null, b: number | null) => (a !== null ? a : b);
  return { ...video, views: pick(live.views, video.views), reach: pick(live.reach, video.reach), shares: pick(live.shares, video.shares), saves: pick(live.saves, video.saves), comments: pick(live.comments, video.comments) };
}

const LIVE_FIELDS = ["views", "reach", "shares", "saves", "comments"] as const;
/** Al editar un video enlazado a una medición, los números en vivo no se copian a sus columnas propias (se borran con la cuenta y no deben quedarse). */
export function stripLive<T extends Record<string, unknown>>(data: T, linked: boolean): T {
  if (!linked) return data;
  const out: Record<string, unknown> = { ...data };
  for (const k of LIVE_FIELDS) delete out[k];
  return out as T;
}

export type VideoPort = {
  isLinked(orgId: string, metricId: string): Promise<boolean>;
  candidates(orgId: string, clientId: string, from: Date, to: Date): Promise<ManualCandidate[]>;
  link(orgId: string, videoId: string, metricId: string): Promise<boolean>;
  contentItemFor(orgId: string, clientId: string, remoteIds: string[]): Promise<string | null>;
  create(row: { orgId: string; clientId: string; contentItemId: string | null; metricId: string; title: string; platform: string; publishedAt: Date }): Promise<"created" | "duplicate">;
};

/** Una publicación de video medida = una fila en «Videos registrados». Idempotente. */
export async function syncVideo(
  db: VideoPort,
  orgId: string,
  a: { clientId: string; network: string },
  item: { externalId: string; mediaType: string; caption: string | null; publishedAt: Date },
  metricId: string,
  /** Fechas de TODOS los videos medidos de esta marca y red: si hay más de uno ese día, no se adivina cuál es el manual. */
  peers: Date[],
): Promise<"already" | "linked" | "created" | "duplicate"> {
  if (await db.isLinked(orgId, metricId)) return "already";
  const near = await db.candidates(orgId, a.clientId, new Date(item.publishedAt.getTime() - 2 * DAY_MS), new Date(item.publishedAt.getTime() + 2 * DAY_MS));
  const sameDay = peers.filter((p) => cancunDay(p) === cancunDay(item.publishedAt)).length;
  const matched = sameDay <= 1 ? pickManualMatch(near, a.network, item.publishedAt) : null;
  // Si otra pasada ya se llevó ese manual, esta publicación igual tiene que quedar con su video.
  if (matched && (await db.link(orgId, matched, metricId))) return "linked";
  const contentItemId = await db.contentItemFor(orgId, a.clientId, [item.externalId, item.externalId.split("_").pop() ?? item.externalId]);
  return db.create({ orgId, clientId: a.clientId, contentItemId, metricId, title: videoTitle(item.caption, item.publishedAt, item.mediaType), platform: PLATFORM_LABEL[a.network] ?? a.network, publishedAt: item.publishedAt });
}
