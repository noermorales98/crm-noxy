// Lectura de estadísticas de Instagram y Facebook por la Graph API. SOLO GET: la red entra como `get(url)`, así que
// este módulo no puede publicar, editar ni borrar. Sin SDK. Los errores salen como un `kind` fijo, nunca con el texto de Meta
// (puede traer tokens). Facebook se lee con el token de PÁGINA que el CRM guarda por cuenta; Graph rechaza el de usuario (#190).
export type InsightsReply = { status: number; json: unknown };
export type InsightsGet = (url: string) => Promise<InsightsReply>;
export type FailKind = "NO_PERMISSION" | "TOKEN" | "UNAVAILABLE" | "RATE_LIMIT" | "NETWORK";
export type Fail = { ok: false; kind: FailKind };
export type Network = "INSTAGRAM" | "FACEBOOK";

export type MediaItem = {
  externalId: string;
  mediaType: string;
  publishedAt: Date;
  permalink: string | null;
  caption: string | null;
  thumbnailUrl: string | null;
  likes: number | null;
  comments: number | null;
  /** Solo Facebook: compartidos que informa el propio objeto. */
  shares: number | null;
};
export type MediaNumbers = { views: number | null; reach: number | null; saves: number | null; shares: number | null; interactions: number | null };
export type AccountNumbers = { followers: number | null; mediaCount: number | null; reach: number | null };

const IG_METRICS = ["reach", "views", "saved", "shares", "total_interactions"] as const;
const FB_METRICS: { key: "views" | "reach"; metric: string }[] = [
  { key: "views", metric: "post_media_view" },
  { key: "reach", metric: "post_total_media_view_unique" },
];

type GraphError = { code?: number };
const errorOf = (r: InsightsReply): GraphError | null => {
  const e = (r.json as { error?: GraphError } | null)?.error;
  return e && typeof e === "object" ? e : null;
};
// Una respuesta 2xx sin un objeto JSON (cuerpo vacío, HTML de un proxy) no es éxito: se trata como «no disponible».
const okReply = (r: InsightsReply) => r.status >= 200 && r.status < 300 && typeof r.json === "object" && r.json !== null && !errorOf(r);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const text = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
/** Solo enlaces https: lo que Meta devuelve se muestra y se abre desde la pantalla. */
const https = (v: unknown): string | null => {
  const t = text(v);
  return t !== null && /^https:\/\//i.test(t) ? t : null;
};
/** Un id de Meta es alfanumérico (Facebook añade «_»): cualquier otra cosa no entra a una ruta de consulta. */
const SAFE_ID = /^[A-Za-z0-9_-]+$/;

/** Error de Graph → clase fija. 100 = métrica o campo que no existe para ese objeto: es «no disponible», no un fallo de acceso. */
export function classifyFail(r: InsightsReply): FailKind {
  const code = errorOf(r)?.code;
  if (code === 190 || code === 102) return "TOKEN";
  if (code === 10 || (typeof code === "number" && code >= 200 && code <= 299)) return "NO_PERMISSION";
  if ((typeof code === "number" && [4, 17, 32, 613].includes(code)) || r.status === 429) return "RATE_LIMIT";
  if (r.status === 0 || r.status >= 500) return "NETWORK";
  return "UNAVAILABLE";
}
/** Un fallo que corta toda la lectura de la cuenta (a diferencia de una métrica suelta que no existe). */
const fatal = (k: FailKind) => k === "TOKEN" || k === "NO_PERMISSION" || k === "RATE_LIMIT" || k === "NETWORK";

export interface InsightsDeps {
  get: InsightsGet;
  graphVersion?: string;
}

export class MetaInsights {
  private readonly d: InsightsDeps;
  constructor(deps: InsightsDeps) {
    this.d = deps;
  }
  private url(path: string, q: Record<string, string>, token: string) {
    return `https://graph.facebook.com/${this.d.graphVersion ?? "v21.0"}/${path.split("/").map(encodeURIComponent).join("/")}?${new URLSearchParams({ ...q, access_token: token })}`;
  }
  private async call(path: string, q: Record<string, string>, token: string): Promise<{ ok: true; json: unknown } | Fail> {
    let r: InsightsReply;
    try {
      r = await this.d.get(this.url(path, q, token));
    } catch {
      return { ok: false, kind: "NETWORK" };
    }
    return okReply(r) ? { ok: true, json: r.json } : { ok: false, kind: classifyFail(r) };
  }

  /** Seguidores, publicaciones y alcance del día. Un dato que Graph no entrega queda `null`. */
  async readAccount(network: Network, externalId: string, token: string): Promise<({ ok: true } & AccountNumbers) | Fail> {
    const head = await this.call(externalId, { fields: network === "INSTAGRAM" ? "followers_count,media_count" : "followers_count,fan_count" }, token);
    if (!head.ok) return head;
    const j = head.json as Record<string, unknown>;
    const followers = num(j.followers_count) ?? (network === "FACEBOOK" ? num(j.fan_count) : null);
    let reach: number | null = null;
    if (network === "INSTAGRAM") {
      const r = await this.call(`${externalId}/insights`, { metric: "reach", period: "day", metric_type: "total_value" }, token);
      if (!r.ok && fatal(r.kind)) return r;
      if (r.ok) reach = valueOf(r.json, "reach");
    }
    return { ok: true, followers, mediaCount: network === "INSTAGRAM" ? num(j.media_count) : null, reach };
  }

  /** Últimas publicaciones de la cuenta (con tope). */
  async listMedia(network: Network, externalId: string, token: string, limit: number): Promise<{ ok: true; items: MediaItem[] } | Fail> {
    const ig = network === "INSTAGRAM";
    const path = ig ? `${externalId}/media` : `${externalId}/published_posts`;
    const lim = String(Math.max(1, Math.min(limit, 100)));
    const igFields = "id,media_type,media_product_type,timestamp,permalink,caption,thumbnail_url,media_url,like_count,comments_count";
    const fbBase = "id,message,created_time,permalink_url,full_picture,attachments{media_type},shares";
    let r = await this.call(path, { fields: ig ? igFields : `${fbBase},reactions.summary(true).limit(0),comments.summary(true).limit(0)`, limit: lim }, token);
    // Reacciones y comentarios de una publicación de Facebook exigen un permiso aparte (pages_read_user_content): sin él se leen las vistas y el alcance igual y esos dos quedan en «—».
    if (!ig && !r.ok && r.kind === "NO_PERMISSION") r = await this.call(path, { fields: fbBase, limit: lim }, token);
    if (!r.ok) return r;
    const data = (r.json as { data?: unknown }).data;
    const items: MediaItem[] = [];
    for (const raw of Array.isArray(data) ? data : []) {
      const m = raw as Record<string, unknown>;
      const id = text(m.id);
      const when = new Date(String(ig ? m.timestamp : m.created_time));
      if (!id || !SAFE_ID.test(id) || Number.isNaN(when.getTime())) continue;
      if (ig) {
        const kind = text(m.media_product_type) === "REELS" ? "REEL" : (text(m.media_type) ?? "IMAGE");
        items.push({ externalId: id, mediaType: kind, publishedAt: when, permalink: https(m.permalink), caption: text(m.caption), thumbnailUrl: https(m.thumbnail_url) ?? https(m.media_url), likes: num(m.like_count), comments: num(m.comments_count), shares: null });
      } else {
        const att = (m.attachments as { data?: { media_type?: unknown }[] } | undefined)?.data?.[0]?.media_type;
        items.push({
          externalId: id, mediaType: (text(att) ?? "POST").toUpperCase(), publishedAt: when, permalink: https(m.permalink_url), caption: text(m.message), thumbnailUrl: https(m.full_picture),
          likes: num((m.reactions as { summary?: { total_count?: unknown } } | undefined)?.summary?.total_count),
          comments: num((m.comments as { summary?: { total_count?: unknown } } | undefined)?.summary?.total_count),
          shares: num((m.shares as { count?: unknown } | undefined)?.count),
        });
      }
    }
    return { ok: true, items };
  }

  /** Números de una publicación. Cada métrica que Graph no entrega queda `null` (nunca 0). */
  async readMedia(network: Network, mediaId: string, token: string): Promise<({ ok: true } & MediaNumbers) | Fail> {
    const out: MediaNumbers = { views: null, reach: null, saves: null, shares: null, interactions: null };
    if (network === "INSTAGRAM") {
      const all = await this.call(`${mediaId}/insights`, { metric: IG_METRICS.join(",") }, token);
      if (all.ok) {
        fill(out, all.json);
        return { ok: true, ...out };
      }
      if (fatal(all.kind)) return all;
      // Alguna métrica no existe para este tipo de publicación: se piden una a una y las que fallan quedan sin dato.
      for (const m of IG_METRICS) {
        const one = await this.call(`${mediaId}/insights`, { metric: m }, token);
        if (!one.ok && fatal(one.kind)) return one;
        if (one.ok) fill(out, one.json);
      }
      return { ok: true, ...out };
    }
    for (const { key, metric } of FB_METRICS) {
      const one = await this.call(`${mediaId}/insights`, { metric }, token);
      if (!one.ok && fatal(one.kind)) return one;
      if (one.ok) out[key] = valueOf(one.json, metric);
    }
    return { ok: true, ...out };
  }
}

/** Valor de una métrica en la respuesta de `insights` (`values[0].value` o `total_value.value`). */
function valueOf(json: unknown, name: string): number | null {
  const data = (json as { data?: { name?: unknown; values?: { value?: unknown }[]; total_value?: { value?: unknown } }[] }).data;
  const row = Array.isArray(data) ? data.find((d) => d.name === name) : undefined;
  return num(row?.total_value?.value) ?? num(row?.values?.[0]?.value);
}
function fill(out: MediaNumbers, json: unknown) {
  out.reach = valueOf(json, "reach") ?? out.reach;
  out.views = valueOf(json, "views") ?? out.views;
  out.saves = valueOf(json, "saved") ?? out.saves;
  out.shares = valueOf(json, "shares") ?? out.shares;
  out.interactions = valueOf(json, "total_interactions") ?? out.interactions;
}
