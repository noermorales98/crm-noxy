// Publicación en Instagram y Facebook por la Graph API (T015). Sin SDK: la red se inyecta para probarla.
// @ts-expect-error Node runner requires an explicit extension.
import { detailFromGraph, type MetaErrorDetail } from "../meta-error-detail.ts";
export type GraphReply = { status: number; json: unknown };
export type GraphHttp = (method: "GET" | "POST" | "DELETE", url: string, body?: Record<string, string>, headers?: Record<string, string>) => Promise<GraphReply>;

export type PublishTarget = { network: "INSTAGRAM" | "FACEBOOK" | string; externalId: string; accessToken: string; caption: string };
export type PublishMedia = { url: string };
export type StepResult =
  | { ok: true; externalPostId: string; permalink: string }
  | { ok: false; reason: string; retriable: boolean; outcomeUnknown: boolean; reconnect: boolean; detail?: MetaErrorDetail };
type StepFail = Extract<StepResult, { ok: false }>;

/** Formatos de publicación (fase 2). */
export type PostFormat = "IMAGE" | "CAROUSEL" | "REEL" | "STORY" | "VIDEO";
export type MediaItem = { url: string; kind: "IMAGE" | "VIDEO" };
type FailedState = { state: "FAILED"; reason: string; retriable: boolean; outcomeUnknown: boolean; reconnect: boolean; detail?: MetaErrorDetail };
/** Resultado de ENVIAR a la red: terminó (DONE), la red lo está procesando (PROCESSING) o falló. Nunca espera dentro de la petición. */
export type StartResult = { state: "DONE"; externalPostId: string; permalink: string } | { state: "PROCESSING"; containerId: string } | FailedState;
export type CheckResult = { state: "IN_PROGRESS" } | { state: "READY" } | FailedState;

export interface MetaDeps {
  http: GraphHttp;
  graphVersion?: string;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

const CONTAINER_WAIT_MS = 20_000;
/** Presupuesto total antes de enviar «publicar»: con el plazo de cada llamada (20 s) cabe en los 60 s de la ruta. */
const BUDGET_BEFORE_PUBLISH_MS = 30_000;
const PERMALINK_UNTIL_MS = 45_000;
const POLL_MS = 2_000;

const fail = (reason: string, o: { retriable?: boolean; outcomeUnknown?: boolean; reconnect?: boolean; detail?: MetaErrorDetail } = {}): StepFail => ({
  ok: false,
  reason,
  retriable: o.retriable ?? false,
  outcomeUnknown: o.outcomeUnknown ?? false,
  reconnect: o.reconnect ?? false,
  ...(o.detail ? { detail: o.detail } : {}),
});

type GraphError = { code?: number; error_subcode?: number; message?: string; is_transient?: boolean };
const errorOf = (r: GraphReply): GraphError | null => {
  const e = (r.json as { error?: GraphError } | null)?.error;
  return e && typeof e === "object" ? e : null;
};
const isOk = (r: GraphReply) => r.status >= 200 && r.status < 300 && !errorOf(r);
const failed = (f: StepFail): FailedState => ({ state: "FAILED", reason: f.reason, retriable: f.retriable, outcomeUnknown: f.outcomeUnknown, reconnect: f.reconnect, ...(f.detail ? { detail: f.detail } : {}) });
const noContact = (): StepFail => fail("No se pudo contactar a Meta. Intenta de nuevo.", { retriable: true });
const idOf = (r: GraphReply, key = "id"): string | null => {
  const v = (r.json as Record<string, unknown> | null)?.[key];
  return isOk(r) && typeof v === "string" && v.length > 0 ? v : null;
};

/** Clasifica un error de Graph con textos fijos (nunca el mensaje de Meta: puede traer tokens). */
function classify(r: GraphReply, afterSend: boolean): StepFail {
  const e = errorOf(r);
  const code = typeof e?.code === "number" ? e.code : null;
  // Lo que Meta dijo, saneado y con tope: sirve para diagnosticar y nunca se interpreta más allá de su propio código.
  const detail = detailFromGraph(r.status, r.json) ?? undefined;
  const f = (reason: string, o: { retriable?: boolean; outcomeUnknown?: boolean; reconnect?: boolean } = {}) => fail(reason, { ...o, detail });
  if (code === 190 || code === 102 || code === 10 || (code !== null && code >= 200 && code <= 299)) {
    return f("Meta ya no permite publicar con esta cuenta. Vuelve a conectarla.", { reconnect: true });
  }
  // Límites de tasa: Meta rechazó antes de escribir, es seguro reintentar aunque sea la orden de publicar.
  if ((code !== null && [4, 17, 32, 613].includes(code)) || r.status === 429) return f("Meta está limitando las publicaciones. Intenta de nuevo en unos minutos.", { retriable: true });
  // Errores transitorios (códigos 1 y 2, o los que Meta marca con is_transient) y respuestas sin error claro:
  // si ya se envió la orden de publicar, Meta pudo haber publicado.
  const transient = code === 1 || code === 2 || e?.is_transient === true;
  if (afterSend && (transient || !e)) return f("Meta no confirmó si la publicación se hizo.", { outcomeUnknown: true });
  if (transient) return f("Meta falló momentáneamente. Intenta de nuevo en unos minutos.", { retriable: true });
  if (e) {
    // El texto corto solo lleva números; lo que Meta escribió va en `detail`. Sin subcódigo ni mensaje no se afirma ninguna causa.
    const sub = typeof e.error_subcode === "number" ? `, subcódigo ${e.error_subcode}` : "";
    const explained = sub !== "" || !!detail?.message || !!detail?.userMsg;
    return f(`Meta rechazó la publicación (código ${code ?? "desconocido"}${sub}).${explained ? "" : " Meta no indicó el motivo; la causa es indeterminada."}`);
  }
  if (r.status >= 500 || r.status === 0) return f("Meta no respondió. Intenta de nuevo.", { retriable: true });
  return f(`Meta respondió con un error (${r.status}).`);
}

/** Resultado de borrar en la red. `gone`: ya no existía (se cuenta como borrado). */
export type RemoveResult = { ok: true; gone: boolean } | { ok: false; reason: string; retriable: boolean; reconnect: boolean };
const NET_LABEL: Record<string, string> = { INSTAGRAM: "Instagram", FACEBOOK: "Facebook" };

export class MetaProvider {
  private readonly d: MetaDeps;
  constructor(deps: MetaDeps) {
    this.d = deps;
  }
  private get base() {
    return `https://graph.facebook.com/${this.d.graphVersion ?? "v21.0"}`;
  }
  private now() {
    return this.d.now ? this.d.now() : Date.now();
  }
  private sleep(ms: number) {
    return this.d.sleep ? this.d.sleep(ms) : new Promise<void>((r) => setTimeout(r, ms));
  }

  /** Borra una publicación ya hecha. Idempotente: si la red dice que ya no existe, cuenta como borrada. */
  async remove(target: { network: string; accessToken: string }, externalPostId: string): Promise<RemoveResult> {
    const net = NET_LABEL[target.network] ?? "la red";
    let r: GraphReply;
    try {
      r = await this.d.http("DELETE", `${this.base}/${encodeURIComponent(externalPostId)}?${new URLSearchParams({ access_token: target.accessToken })}`);
    } catch {
      return { ok: false, reason: `No se pudo contactar a ${net}. Intenta de nuevo.`, retriable: true, reconnect: false };
    }
    if (isOk(r)) return { ok: true, gone: false };
    const e = errorOf(r);
    const code = typeof e?.code === "number" ? e.code : null;
    if (r.status === 404 || (code === 100 && (e?.error_subcode === 33 || /does not exist/i.test(e?.message ?? "")))) return { ok: true, gone: true };
    if (code === 190 || code === 102 || code === 10 || (code !== null && code >= 200 && code <= 299)) {
      return { ok: false, reason: `${net} no permitió borrarlo con esta cuenta (acceso vencido o falta un permiso). Reconecta la cuenta o bórralo desde la app.`, retriable: false, reconnect: true };
    }
    if ((code !== null && [1, 2, 4, 17, 32, 613].includes(code)) || r.status === 429 || r.status >= 500 || r.status === 0) {
      return { ok: false, reason: `${net} no respondió bien. Intenta de nuevo en unos minutos.`, retriable: true, reconnect: false };
    }
    return { ok: false, reason: `${net} rechazó el borrado (código ${code ?? r.status}). Bórralo desde la app.`, retriable: false, reconnect: false };
  }

  async publishStep(target: PublishTarget, media: PublishMedia): Promise<StepResult> {
    if (target.network === "INSTAGRAM") return this.instagram(target, media);
    if (target.network === "FACEBOOK") return this.facebook(target, media);
    return fail("Red no admitida todavía.");
  }

  private async instagram(t: PublishTarget, m: PublishMedia): Promise<StepResult> {
    const tok = t.accessToken;
    const startedAt = this.now();
    let container: GraphReply;
    try {
      container = await this.d.http("POST", `${this.base}/${t.externalId}/media`, { image_url: m.url, caption: t.caption, access_token: tok });
    } catch {
      return fail("No se pudo contactar a Meta. Intenta de nuevo.", { retriable: true });
    }
    const id = (container.json as { id?: unknown } | null)?.id;
    if (!isOk(container) || typeof id !== "string") return classify(container, false);

    const deadline = this.now() + CONTAINER_WAIT_MS;
    for (;;) {
      let st: GraphReply;
      try {
        st = await this.d.http("GET", `${this.base}/${id}?${new URLSearchParams({ fields: "status_code", access_token: tok })}`);
      } catch {
        return fail("No se pudo contactar a Meta. Intenta de nuevo.", { retriable: true });
      }
      if (!isOk(st)) return classify(st, false);
      const code = (st.json as { status_code?: string } | null)?.status_code;
      if (code === "FINISHED") break;
      if (code === "ERROR" || code === "EXPIRED") return fail("Instagram no pudo procesar la imagen. Revisa que sea JPEG y cumpla la proporción.");
      if (this.now() >= deadline) return fail("Instagram tardó demasiado en procesar la imagen. Intenta de nuevo.", { retriable: true });
      await this.sleep(POLL_MS);
    }

    if (this.now() - startedAt > BUDGET_BEFORE_PUBLISH_MS) return fail("Instagram tardó demasiado en procesar la imagen. Intenta de nuevo.", { retriable: true });
    let pub: GraphReply;
    try {
      pub = await this.d.http("POST", `${this.base}/${t.externalId}/media_publish`, { creation_id: id, access_token: tok });
    } catch {
      return fail("Meta no confirmó si la publicación se hizo.", { outcomeUnknown: true });
    }
    const mediaId = (pub.json as { id?: unknown } | null)?.id;
    if (!isOk(pub) || typeof mediaId !== "string") return classify(pub, true);
    return { ok: true, externalPostId: mediaId, permalink: this.now() - startedAt > PERMALINK_UNTIL_MS ? "https://www.instagram.com/" : await this.permalink(mediaId, "permalink", tok, "https://www.instagram.com/") };
  }

  private async facebook(t: PublishTarget, m: PublishMedia): Promise<StepResult> {
    let r: GraphReply;
    try {
      r = await this.d.http("POST", `${this.base}/${t.externalId}/photos`, { url: m.url, message: t.caption, published: "true", access_token: t.accessToken });
    } catch {
      return fail("Meta no confirmó si la publicación se hizo.", { outcomeUnknown: true });
    }
    const j = r.json as { id?: unknown; post_id?: unknown } | null;
    const postId = typeof j?.post_id === "string" ? j.post_id : typeof j?.id === "string" ? j.id : null;
    if (!isOk(r) || !postId) return classify(r, true);
    return { ok: true, externalPostId: postId, permalink: await this.permalink(postId, "permalink_url", t.accessToken, `https://www.facebook.com/${postId}`) };
  }


  // ── Fase 2: carrusel, Reel, historia y video. Enviar y consultar son pasos separados: nunca se espera dentro de la petición. ──
  private async send(method: "GET" | "POST", url: string, body?: Record<string, string>, headers?: Record<string, string>): Promise<GraphReply | null> {
    try {
      return await this.d.http(method, url, body, headers);
    } catch {
      return null;
    }
  }

  /** Envía el contenido a la red. `DONE` = ya publicado; `PROCESSING` = la red lo procesa, se consulta con `check` y se cierra con `finish`. */
  async start(t: PublishTarget, spec: { format: PostFormat; media: MediaItem[] }): Promise<StartResult> {
    if (spec.media.length === 0) return failed(fail("Falta el archivo de la publicación."));
    if (spec.format === "IMAGE") {
      const r = await this.publishStep(t, { url: spec.media[0].url });
      return r.ok ? { state: "DONE", externalPostId: r.externalPostId, permalink: r.permalink } : failed(r);
    }
    if (t.network === "INSTAGRAM") return this.igStart(t, spec.format, spec.media);
    if (t.network === "FACEBOOK") return this.fbStart(t, spec.format, spec.media);
    return failed(fail("Red no admitida todavía."));
  }

  /** ¿La red ya terminó de procesar? Un fallo al consultar es reintentable: no es un fallo del archivo. */
  async check(t: PublishTarget, containerId: string): Promise<CheckResult> {
    const ig = t.network === "INSTAGRAM";
    const r = await this.send("GET", `${this.base}/${containerId}?${new URLSearchParams({ fields: ig ? "status_code" : "status", access_token: t.accessToken })}`);
    if (!r) return failed(noContact());
    if (!isOk(r)) return failed(classify(r, false));
    const j = r.json as { status_code?: string; status?: { video_status?: string } } | null;
    if (ig) {
      if (j?.status_code === "FINISHED") return { state: "READY" };
      if (j?.status_code === "ERROR") return failed(fail("Instagram no pudo procesar el archivo. Revisa que cumpla los requisitos del formato y vuelve a intentarlo."));
      if (j?.status_code === "EXPIRED") return failed(fail("Instagram dejó caducar el archivo antes de publicarlo. Vuelve a publicarlo."));
      return { state: "IN_PROGRESS" };
    }
    const v = j?.status?.video_status;
    if (v === "ready") return { state: "READY" };
    if (v === "error" || v === "upload_failed" || v === "expired") return failed(fail("Facebook no pudo procesar el video. Revisa que cumpla los requisitos del formato y vuelve a intentarlo."));
    return { state: "IN_PROGRESS" };
  }

  /** Cierra la publicación cuando la red terminó de procesar. En Instagram pide publicar; en Facebook ya se pidió al enviar y solo se busca el enlace. */
  async finish(t: PublishTarget, containerId: string): Promise<StepResult> {
    if (t.network === "FACEBOOK") return { ok: true, externalPostId: containerId, permalink: await this.permalink(containerId, "permalink_url", t.accessToken, `https://www.facebook.com/${containerId}`) };
    const pub = await this.send("POST", `${this.base}/${t.externalId}/media_publish`, { creation_id: containerId, access_token: t.accessToken });
    if (!pub) return fail("Meta no confirmó si la publicación se hizo.", { outcomeUnknown: true });
    const mediaId = idOf(pub);
    if (!mediaId) return classify(pub, true);
    return { ok: true, externalPostId: mediaId, permalink: await this.permalink(mediaId, "permalink", t.accessToken, "https://www.instagram.com/") };
  }

  private async igStart(t: PublishTarget, format: PostFormat, media: MediaItem[]): Promise<StartResult> {
    const url = `${this.base}/${t.externalId}/media`;
    let body: Record<string, string>;
    if (format === "CAROUSEL") {
      const parts = await Promise.all(
        media.map(async (m): Promise<string | StepFail> => {
          const r = await this.send("POST", url, { image_url: m.url, is_carousel_item: "true", access_token: t.accessToken });
          if (!r) return noContact();
          return idOf(r) ?? classify(r, false);
        }),
      );
      const bad = parts.findIndex((x) => typeof x !== "string");
      if (bad >= 0) {
        const f = parts[bad] as StepFail;
        return failed({ ...f, reason: `Imagen ${bad + 1}: ${f.reason}` });
      }
      body = { media_type: "CAROUSEL", children: (parts as string[]).join(","), caption: t.caption, access_token: t.accessToken };
    } else if (format === "STORY") {
      const m = media[0];
      body = { media_type: "STORIES", [m.kind === "VIDEO" ? "video_url" : "image_url"]: m.url, access_token: t.accessToken };
    } else {
      // REEL, y también VIDEO: en Instagram un video de feed se publica como Reel.
      body = { media_type: "REELS", video_url: media[0].url, caption: t.caption, share_to_feed: "true", access_token: t.accessToken };
    }
    const r = await this.send("POST", url, body);
    if (!r) return failed(noContact());
    const id = idOf(r);
    if (id) return { state: "PROCESSING", containerId: id };
    const c = classify(r, false);
    // La documentación de Meta no dice qué cuentas admiten historias: se envía y, si la rechaza, el motivo habla de la historia.
    return failed(format === "STORY" && !c.retriable && !c.reconnect ? { ...c, reason: c.reason.replace("Meta rechazó la publicación", "Meta no admitió la historia con esta cuenta") } : c);
  }

  private async fbStart(t: PublishTarget, format: PostFormat, media: MediaItem[]): Promise<StartResult> {
    const page = `${this.base}/${t.externalId}`;
    const tok = t.accessToken;
    // Fotos sin publicar: sirven para el carrusel («varias fotos») y para la historia de foto.
    const photos = async (): Promise<string[] | StepFail> => {
      const parts = await Promise.all(
        media.map(async (m): Promise<string | StepFail> => {
          const r = await this.send("POST", `${page}/photos`, { url: m.url, published: "false", access_token: tok });
          if (!r) return noContact();
          return idOf(r) ?? classify(r, false);
        }),
      );
      const bad = parts.findIndex((x) => typeof x !== "string");
      if (bad >= 0) {
        const f = parts[bad] as StepFail;
        return { ...f, reason: media.length > 1 ? `Imagen ${bad + 1}: ${f.reason}` : f.reason };
      }
      return parts as string[];
    };
    const done = async (postId: string): Promise<StartResult> => ({ state: "DONE", externalPostId: postId, permalink: await this.permalink(postId, "permalink_url", tok, `https://www.facebook.com/${postId}`) });

    if (format === "CAROUSEL") {
      const ids = await photos();
      if (!Array.isArray(ids)) return failed(ids);
      const r = await this.send("POST", `${page}/feed`, { message: t.caption, attached_media: JSON.stringify(ids.map((media_fbid) => ({ media_fbid }))), access_token: tok });
      if (!r) return failed(fail("Meta no confirmó si la publicación se hizo.", { outcomeUnknown: true }));
      const postId = idOf(r);
      return postId ? done(postId) : failed(classify(r, true));
    }
    if (format === "STORY" && media[0].kind === "IMAGE") {
      const ids = await photos();
      if (!Array.isArray(ids)) return failed(ids);
      const r = await this.send("POST", `${page}/photo_stories`, { photo_id: ids[0], access_token: tok });
      if (!r) return failed(fail("Meta no confirmó si la publicación se hizo.", { outcomeUnknown: true }));
      const postId = idOf(r, "post_id");
      return postId ? done(postId) : failed(classify(r, true));
    }
    if (format === "VIDEO") {
      const r = await this.send("POST", `${page}/videos`, { file_url: media[0].url, description: t.caption, access_token: tok });
      if (!r) return failed(fail("Meta no confirmó si la publicación se hizo.", { outcomeUnknown: true }));
      const id = idOf(r);
      return id ? { state: "PROCESSING", containerId: id } : failed(classify(r, true));
    }
    // REEL e historia de video: subida reanudable por dirección pública en tres pasos.
    const reel = format === "REEL";
    const ep = `${page}/${reel ? "video_reels" : "video_stories"}`;
    const st = await this.send("POST", ep, { upload_phase: "start", access_token: tok });
    if (!st) return failed(noContact());
    const videoId = idOf(st, "video_id");
    const uploadUrl = (st.json as { upload_url?: unknown } | null)?.upload_url;
    if (!videoId || typeof uploadUrl !== "string") return failed(classify(st, false));
    // El token solo se envía a un servidor de Meta, nunca a una dirección que devuelva la respuesta sin comprobar.
    if (!uploadUrl.startsWith("https://rupload.facebook.com/")) return failed(fail("Meta devolvió una dirección de subida inesperada. Intenta de nuevo.", { retriable: true }));
    const up = await this.send("POST", uploadUrl, undefined, { Authorization: `OAuth ${tok}`, file_url: media[0].url });
    if (!up) return failed(noContact());
    if (!isOk(up)) return failed(classify(up, false));
    const fin = await this.send("POST", ep, { video_id: videoId, upload_phase: "finish", ...(reel ? { video_state: "PUBLISHED", description: t.caption } : {}), access_token: tok });
    if (!fin) return failed(fail("Meta no confirmó si la publicación se hizo.", { outcomeUnknown: true }));
    if (!isOk(fin)) return failed(classify(fin, true));
    return { state: "PROCESSING", containerId: videoId };
  }

  /** El permalink es un extra: si falla, la publicación sigue siendo un éxito. */
  private async permalink(id: string, field: string, token: string, fallback: string): Promise<string> {
    try {
      const r = await this.d.http("GET", `${this.base}/${id}?${new URLSearchParams({ fields: field, access_token: token })}`);
      const v = (r.json as Record<string, unknown> | null)?.[field];
      return isOk(r) && typeof v === "string" && v.startsWith("https://") ? v : fallback;
    } catch {
      return fallback;
    }
  }
}

/** Cliente HTTP real: POST como formulario, GET con la query ya armada, 20 s de plazo. */
export const fetchGraphHttp: GraphHttp = async (method, url, body, headers) => {
  const res = await fetch(url, {
    method,
    headers: body || headers ? { ...(body ? { "content-type": "application/x-www-form-urlencoded" } : {}), ...(headers ?? {}) } : undefined,
    body: body ? new URLSearchParams(body).toString() : undefined,
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
};
