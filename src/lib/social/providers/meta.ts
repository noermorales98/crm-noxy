// Publicación en Instagram y Facebook por la Graph API (T015). Sin SDK: la red se inyecta para probarla.
export type GraphReply = { status: number; json: unknown };
export type GraphHttp = (method: "GET" | "POST", url: string, body?: Record<string, string>) => Promise<GraphReply>;

export type PublishTarget = { network: "INSTAGRAM" | "FACEBOOK" | string; externalId: string; accessToken: string; caption: string };
export type PublishMedia = { url: string };
export type StepResult =
  | { ok: true; externalPostId: string; permalink: string }
  | { ok: false; reason: string; retriable: boolean; outcomeUnknown: boolean; reconnect: boolean };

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

const fail = (reason: string, o: { retriable?: boolean; outcomeUnknown?: boolean; reconnect?: boolean } = {}): StepResult => ({
  ok: false,
  reason,
  retriable: o.retriable ?? false,
  outcomeUnknown: o.outcomeUnknown ?? false,
  reconnect: o.reconnect ?? false,
});

type GraphError = { code?: number; message?: string };
const errorOf = (r: GraphReply): GraphError | null => {
  const e = (r.json as { error?: GraphError } | null)?.error;
  return e && typeof e === "object" ? e : null;
};
const isOk = (r: GraphReply) => r.status >= 200 && r.status < 300 && !errorOf(r);

/** Clasifica un error de Graph con textos fijos (nunca el mensaje de Meta: puede traer tokens). */
function classify(r: GraphReply, afterSend: boolean): StepResult {
  const e = errorOf(r);
  const code = typeof e?.code === "number" ? e.code : null;
  if (code === 190 || code === 102 || code === 10 || (code !== null && code >= 200 && code <= 299)) {
    return fail("Meta ya no permite publicar con esta cuenta. Vuelve a conectarla.", { reconnect: true });
  }
  // Límites de tasa: Meta rechazó antes de escribir, es seguro reintentar aunque sea la orden de publicar.
  if ((code !== null && [4, 17, 32, 613].includes(code)) || r.status === 429) return fail("Meta está limitando las publicaciones. Intenta de nuevo en unos minutos.", { retriable: true });
  // Errores transitorios (1, 2) y respuestas sin error claro: si ya se envió la orden de publicar, Meta pudo haber publicado.
  const transient = code === 1 || code === 2;
  if (afterSend && (transient || !e)) return fail("Meta no confirmó si la publicación se hizo.", { outcomeUnknown: true });
  if (transient) return fail("Meta falló momentáneamente. Intenta de nuevo en unos minutos.", { retriable: true });
  if (e) return fail(`Meta rechazó la publicación (código ${code ?? "desconocido"}).`);
  if (r.status >= 500 || r.status === 0) return fail("Meta no respondió. Intenta de nuevo.", { retriable: true });
  return fail(`Meta respondió con un error (${r.status}).`);
}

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
export const fetchGraphHttp: GraphHttp = async (method, url, body) => {
  const res = await fetch(url, {
    method,
    headers: body ? { "content-type": "application/x-www-form-urlencoded" } : undefined,
    body: body ? new URLSearchParams(body).toString() : undefined,
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
};
