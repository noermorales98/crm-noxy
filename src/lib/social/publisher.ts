// @ts-expect-error Node runner requires an explicit extension.
import { openToken } from "./token-vault.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { MAX_ATTEMPTS, mediaDeletable, retryWindowOpen } from "./rules/retention.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { CHECK_EVERY_MS, PROCESSING_TIMEOUT_MS, nextRetry } from "./rules/retry.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { scrub } from "./disconnect.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { redact, serializeDetail, type MetaErrorDetail } from "./meta-error-detail.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { pieceStatusAfter } from "./calendar-link.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { CAROUSEL_MAX, formatKindOf, validateFormat } from "./rules/format.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { isEnabled } from "./networks.ts";
import type { AuditData, AuditEvent } from "./disconnect";
import type { StorageProvider } from "./storage/types";
import type { FailKind } from "./rules/retention";
import type { FormatFile, FormatNetwork, PostKind } from "./rules/format";
import type { CheckResult, PostFormat, RemoveResult, PublishMedia, PublishTarget, StartResult, StepResult } from "./providers/meta";

export type TargetStatus = "PENDING" | "CLAIMED" | "PROCESSING" | "PUBLISHED" | "FAILED";
export type PubTarget = {
  id: string; accountId: string; network: string; externalId: string; accountName: string; accountStatus: string; tokenEnc: string | null;
  status: string; attempts: number; lastAttemptAt: Date | null; outcomeUnknown: boolean; permalink: string | null; error: string | null; captionOverride: string | null;
  /** Fase 2: el video que la red procesa, cuándo volver a mirar y la clase del último fallo. */
  containerId?: string | null; nextCheckAt?: Date | null; failKind?: string | null;
  /** Id de la publicación en la red (para borrarla allá). */
  externalPostId?: string | null;
};
export type PubPost = {
  id: string; clientId: string; captionBase: string; status: string; targets: PubTarget[];
  /** POST | REEL | STORY | VIDEO (fase 2); vacío en filas de la fase 1. */
  kind?: string;
  /** Pieza del calendario desde la que se publicó (fase 2). */
  contentItemId?: string | null;
  media: { id: string; url: string; r2Key: string; deletedAt: Date | null; kind?: string; sortOrder?: number }[];
};
export type FinishInput = { status: TargetStatus; externalPostId?: string; permalink?: string; error?: string | null; outcomeUnknown: boolean; attempts: number; at: Date; failKind?: FailKind | null; nextCheckAt?: Date | null;
  /** Detalle saneado del error de la red (JSON con tope). Cada cierre lo reemplaza: sin valor, queda vacío. */
  errorDetail?: string | null };

export interface PublisherDb {
  /** Valida dentro de la organización y del cliente (cuentas y medio) y crea el post con sus destinos; `ok:false` si algo no cuadra. */
  /** `mediaIds` en el orden elegido (el primero es la portada). `contentItemId`: pieza del calendario, que debe ser de la misma organización y cliente. */
  createPost(i: { orgId: string; clientId: string; userId: string; caption: string; accounts: { accountId: string; caption?: string }[]; mediaIds: string[]; kind: PostKind; contentItemId?: string | null; scheduledAt?: Date | null }): Promise<{ ok: true; postId: string } | { ok: false }>;
  /** Datos del medio elegible (confirmado, sin publicar, de esa organización y cliente) o `null`. */
  mediaInfo(orgId: string, clientId: string, mediaId: string): Promise<{ contentType: string; bytes: number; width: number | null; height: number | null; durationSec?: number | null } | null>;
  /** Redes de las cuentas pedidas; `null` si alguna no es de esa organización y cliente. */
  accountNetworks(orgId: string, clientId: string, accountIds: string[]): Promise<string[] | null>;
  /** Programada → borrador de forma atómica (solo gana quien la encuentre aún SCHEDULED). */
  reopenScheduled(orgId: string, postId: string): Promise<boolean>;
  /** Borra una publicación de cualquier estado con sus destinos; los archivos quedan sin dueño (ya se borraron antes). */
  deletePost(orgId: string, postId: string): Promise<void>;
  /** Borra un post en borrador y sus destinos. */
  deleteDraftPost(orgId: string, postId: string): Promise<void>;
  getPost(orgId: string, postId: string): Promise<PubPost | null>;
  /** Reclamo atómico: solo uno gana (PENDING o FAILED con intentos disponibles → CLAIMED). Un resultado incierto solo se reclama con `allowUnknown`. */
  claimTarget(orgId: string, targetId: string, claimToken: string, now: Date, allowUnknown: boolean): Promise<boolean>;
  finishTarget(orgId: string, targetId: string, claimToken: string, r: FinishInput): Promise<void>;
  setAccountStatus(orgId: string, accountId: string, status: "RECONNECT_NEEDED"): Promise<void>;
  setPostStatus(orgId: string, postId: string, status: string, publishedAt: Date | null): Promise<void>;
  staleClaimed(orgId: string, before: Date): Promise<{ id: string; postId: string; accountId: string; claimToken: string | null; attempts: number }[]>;
  notifyReconnect(orgId: string, account: { id: string; name: string }): Promise<void>;
  /** CLAIMED → PROCESSING: la red recibió el archivo y lo procesa. `startedAt` solo al enviar (marca el inicio de la espera de 30 min). */
  markProcessing(orgId: string, targetId: string, claimToken: string, i: { containerId: string; nextCheckAt: Date; attempts: number; startedAt?: Date }): Promise<void>;
  /** Reclamo atómico de una consulta: solo gana quien encuentre el destino PROCESSING y ya vencido (dos llamadas del cron no duplican). */
  claimCheck(orgId: string, targetId: string, claimToken: string, now: Date): Promise<boolean>;
  /** Aviso de que una cuenta de una publicación falló de forma definitiva. Una por destino. */
  notifyPostFailed(orgId: string, i: { postId: string; accountName: string; reason: string }): Promise<void>;
  /** Pasa la pieza del calendario a «subido» con la fecha. Idempotente: una pieza ya subida conserva su fecha. */
  markContentUploaded(orgId: string, itemId: string, at: Date): Promise<void>;
}

export interface PublisherDeps {
  db: PublisherDb;
  provider: {
    publishStep(t: PublishTarget, m: PublishMedia): Promise<StepResult>;
    start(t: PublishTarget, spec: { format: PostFormat; media: { url: string; kind: "IMAGE" | "VIDEO" }[] }): Promise<StartResult>;
    check(t: PublishTarget, containerId: string): Promise<CheckResult>;
    finish(t: PublishTarget, containerId: string): Promise<StepResult>;
    remove(t: { network: string; accessToken: string }, externalPostId: string): Promise<RemoveResult>;
  };
  storage: StorageProvider;
  quota: { release(orgId: string, mediaId: string): Promise<unknown> };
  audit: (orgId: string, event: AuditEvent, data: AuditData) => Promise<void>;
  now?: () => Date;
  newToken?: () => string;
  onError?: (where: string, e: unknown) => void;
}

export type PublishedTarget = { id: string; accountId: string; status: string; permalink: string | null; error: string | null; outcomeUnknown: boolean };
type Result = { status: number; body: Record<string, unknown> };
const STALE_CLAIM_MS = 5 * 60 * 1000;
const MAX_SCHEDULE_MS = 60 * 24 * 3600 * 1000;
const notFound = (): Result => ({ status: 404, body: { error: "No encontrado" } });

export class Publisher {
  private readonly d: PublisherDeps;
  constructor(deps: PublisherDeps) {
    this.d = deps;
  }
  private now() {
    return this.d.now?.() ?? new Date();
  }
  private report(where: string, e: unknown) {
    (this.d.onError ?? ((w, err) => console.error(`[social/publisher] ${w}:`, err instanceof Error ? err.name : "error")))(where, e);
  }
  private async tryAudit(orgId: string, event: AuditEvent, data: AuditData) {
    try {
      await this.d.audit(orgId, event, data);
    } catch (e) {
      this.report("audit", e);
    }
  }

  async create(i: { orgId: string; clientId: string; userId: string; caption: string; accounts: { accountId: string; caption?: string }[]; mediaId?: string; mediaIds?: string[]; kind?: PostKind; contentItemId?: string | null; scheduledAt?: Date | null }): Promise<Result> {
    // `mediaId` es la forma de la fase 1 (una sola imagen); `mediaIds` lleva varios archivos en el orden elegido.
    const mediaIds = i.mediaIds ?? (i.mediaId ? [i.mediaId] : []);
    if (mediaIds.length === 0) return { status: 422, body: { code: "media", message: "Elige al menos un archivo." } };
    if (mediaIds.length > CAROUSEL_MAX || new Set(mediaIds).size !== mediaIds.length) return { status: 422, body: { code: "count", message: `Elige de 1 a ${CAROUSEL_MAX} archivos distintos.` } };
    const kind: PostKind = i.kind ?? "POST";
    const ids = i.accounts.map((a) => a.accountId);
    const [infos, networks] = await Promise.all([Promise.all(mediaIds.map((m) => this.d.db.mediaInfo(i.orgId, i.clientId, m))), this.d.db.accountNetworks(i.orgId, i.clientId, ids)]);
    if (!networks || infos.some((m) => m === null)) return notFound();
    if (!networks.every((n) => isEnabled(n))) return { status: 422, body: { code: "network", message: "Red no disponible: quita esa cuenta para continuar." } };
    // Las reglas de cada red se revalidan aquí: la confirmación de los archivos pudo hacerse con otras cuentas.
    const files: FormatFile[] = (infos as NonNullable<(typeof infos)[number]>[]).map((m) => {
      const video = m.contentType.toLowerCase().startsWith("video/");
      return video ? { contentType: m.contentType, bytes: m.bytes, width: m.width ?? undefined, height: m.height ?? undefined, durationSec: m.durationSec ?? undefined } : { contentType: m.contentType, bytes: m.bytes, width: m.width ?? 0, height: m.height ?? 0 };
    });
    const nets = [...new Set(networks)] as FormatNetwork[];
    const v = validateFormat(formatKindOf(kind, files.length), files, nets);
    for (const n of nets) {
      const c = v.byNetwork[n];
      if (c && !c.ok) return { status: 422, body: { code: c.code, message: c.message, fileIndex: c.fileIndex ?? null, network: n } };
    }
    if (i.scheduledAt != null) {
      const t = i.scheduledAt.getTime();
      const now = this.now().getTime();
      if (!Number.isFinite(t) || t <= now) return { status: 422, body: { code: "schedule", message: "Elige una fecha y hora futuras." } };
      if (t > now + MAX_SCHEDULE_MS) return { status: 422, body: { code: "schedule", message: "Solo se puede programar hasta con 60 días de anticipación." } };
    }
    const r = await this.d.db.createPost({ orgId: i.orgId, clientId: i.clientId, userId: i.userId, caption: i.caption, accounts: i.accounts, mediaIds, kind, contentItemId: i.contentItemId ?? null, scheduledAt: i.scheduledAt ?? null });
    return r.ok ? { status: 200, body: { postId: r.postId } } : notFound();
  }

  /** Destinos «en curso» por más de 5 min: no se sabe si publicaron. Quedan FAILED con resultado incierto (piden confirmación). */
  async reapStale(orgId: string): Promise<number> {
    const stale = await this.d.db.staleClaimed(orgId, new Date(this.now().getTime() - STALE_CLAIM_MS));
    let n = 0;
    const posts = new Set<string>();
    for (const s of stale) {
      if (!s.claimToken) continue;
      await this.d.db.finishTarget(orgId, s.id, s.claimToken, { status: "FAILED", error: "No se supo si la publicación se hizo. Revisa la red antes de reintentar.", outcomeUnknown: true, attempts: s.attempts + 1, at: this.now(), failKind: "UNKNOWN" });
      posts.add(s.postId);
      await this.tryAudit(orgId, "OUTCOME_UNKNOWN", { targetId: s.id, detail: { postId: s.postId, accountId: s.accountId, motivo: "envío sin respuesta" } });
      n++;
    }
    for (const postId of posts) await this.finalize(orgId, postId).catch((e) => this.report("reap-finalize", e));
    return n;
  }

  async publish(orgId: string, postId: string): Promise<Result> {
    await this.reapStale(orgId);
    const post = await this.d.db.getPost(orgId, postId);
    if (!post) return notFound();
    if (post.status === "SCHEDULED") return { status: 409, body: { code: "scheduled", message: "Esta publicación está programada. Cancela la programación o espera a su hora." } };
    const todo = post.targets.filter((t) => t.status === "PENDING");
    if (todo.length > 0) await this.d.db.setPostStatus(orgId, postId, "PUBLISHING", null); // mientras tanto no se puede descartar ni limpiar
    // Cada destino va aislado: un error de infraestructura en uno no tumba a los demás ni impide cerrar el post.
    await Promise.all(todo.map((t) => this.runTarget(orgId, post, t, false).catch((e) => this.report("target", e))));
    return this.finalize(orgId, postId);
  }

  /** Cancela una publicación programada: borra el archivo, libera el espacio y elimina el post. Solo si nadie la ha tomado ya. */
  async cancelScheduled(orgId: string, postId: string, by?: string): Promise<Result> {
    const post = await this.d.db.getPost(orgId, postId);
    if (!post) return notFound();
    // Un borrador es lo que queda si una cancelación anterior se cortó a medias: se puede terminar (reintento).
    if (post.status !== "SCHEDULED" && post.status !== "DRAFT") return { status: 409, body: { code: "not_scheduled", message: "Esta publicación ya no está programada." } };
    // Atómico frente al cron: o la gana la cancelación o la gana la publicación.
    if (post.status === "SCHEDULED" && !(await this.d.db.reopenScheduled(orgId, postId))) return { status: 409, body: { code: "busy", message: "Esta publicación ya se está publicando." } };
    try {
      for (const m of post.media.filter((x) => x.deletedAt === null)) {
        await this.d.storage.delete(m.r2Key);
        await this.d.quota.release(orgId, m.id);
      }
    } catch (e) {
      this.report("cancel", e);
      return { status: 502, body: { code: "storage", message: "No se pudieron borrar los archivos. La publicación quedó como borrador; intenta de nuevo en unos minutos." } };
    }
    await this.d.db.deleteDraftPost(orgId, postId);
    await this.tryAudit(orgId, "POST_CANCELLED", { detail: { postId, by: by ?? null } });
    return { status: 200, body: { ok: true } };
  }

  /**
   * Borra una publicación: en las redes (si `network`), sus archivos de R2 y el registro.
   * Si una red no la borra, no se toca nada local y se dice cuál falló: se puede reintentar (borrar lo ya borrado cuenta como hecho)
   * o elegir «solo del CRM». Programadas y borradores se cancelan como siempre.
   */
  async deletePost(orgId: string, postId: string, o: { network: boolean; by?: string }): Promise<Result> {
    const post = await this.d.db.getPost(orgId, postId);
    if (!post) return notFound();
    if (post.status === "SCHEDULED" || post.status === "DRAFT") return this.cancelScheduled(orgId, postId, o.by);
    if (post.status === "PUBLISHING" || post.status === "PROCESSING" || post.targets.some((t) => t.status === "CLAIMED" || t.status === "PROCESSING")) {
      return { status: 409, body: { code: "busy", message: "Esta publicación se está publicando ahora. Espera a que termine para borrarla." } };
    }
    const removedOn: string[] = [];
    if (o.network) {
      const failures: { targetId: string; account: string; network: string; message: string; reconnect: boolean }[] = [];
      for (const t of post.targets.filter((x) => x.status === "PUBLISHED" && x.externalPostId)) {
        const token = t.accountStatus === "CONNECTED" && t.tokenEnc !== null ? openToken(t.tokenEnc) : null;
        if (token === null) {
          failures.push({ targetId: t.id, account: t.accountName, network: t.network, message: "La cuenta no tiene acceso vigente. Reconéctala o bórralo desde la app.", reconnect: true });
          continue;
        }
        let r: RemoveResult;
        try {
          r = await this.d.provider.remove({ network: t.network, accessToken: token }, t.externalPostId as string);
        } catch (e) {
          this.report("remove", e);
          r = { ok: false, reason: "No se pudo contactar a la red. Intenta de nuevo.", retriable: true, reconnect: false };
        }
        if (r.ok) removedOn.push(t.network);
        else failures.push({ targetId: t.id, account: t.accountName, network: t.network, message: r.reason, reconnect: r.reconnect });
      }
      if (failures.length > 0) return { status: 409, body: { code: "network", message: "No se pudo borrar en todas las redes. No se borró nada del CRM.", failures } };
    }
    try {
      for (const m of post.media.filter((x) => x.deletedAt === null)) {
        await this.d.storage.delete(m.r2Key);
        await this.d.quota.release(orgId, m.id);
      }
    } catch (e) {
      this.report("delete", e);
      return { status: 502, body: { code: "storage", message: "No se pudieron borrar los archivos. La publicación sigue en el CRM; intenta de nuevo en unos minutos." } };
    }
    await this.d.db.deletePost(orgId, postId);
    await this.tryAudit(orgId, "POST_DELETED", { detail: { postId, by: o.by ?? null, network: o.network, removedOn } });
    return { status: 200, body: { ok: true, removedOn } };
  }

  async retryTarget(orgId: string, postId: string, targetId: string, o: { confirm?: boolean }): Promise<Result> {
    await this.reapStale(orgId);
    const post = await this.d.db.getPost(orgId, postId);
    const t = post?.targets.find((x) => x.id === targetId);
    if (!post || !t) return notFound();
    if (t.status === "PUBLISHED") return { status: 409, body: { code: "already_published", message: "Esta cuenta ya publicó." } };
    if (t.status === "CLAIMED" || t.status === "PROCESSING") return { status: 409, body: { code: "busy", message: "Esta cuenta está publicando ahora mismo." } };
    if (t.outcomeUnknown && !o.confirm) {
      return { status: 409, body: { code: "confirm_needed", message: "No se supo si esta cuenta publicó. Revisa la red; si no aparece, confirma para reintentar." } };
    }
    if (t.status === "FAILED" && !retryWindowOpen({ status: "FAILED", attempts: t.attempts, lastAttemptAt: t.lastAttemptAt, failKind: t.failKind as FailKind | null }, this.now())) {
      return { status: 409, body: { code: "closed", message: "Ya no se puede reintentar esta cuenta (3 intentos o 7 días)." } };
    }
    if (post.media.every((m) => m.deletedAt !== null)) {
      return { status: 409, body: { code: "media_gone", message: "La imagen ya se borró. Vuelve a subirla para publicar de nuevo." } };
    }
    await this.d.db.setPostStatus(orgId, postId, "PUBLISHING", null);
    await this.runTarget(orgId, post, t, o.confirm === true).catch((e) => this.report("target", e));
    return this.finalize(orgId, postId);
  }

  private formatOf(post: PubPost, files: number): PostFormat {
    if (post.kind === "REEL" || post.kind === "STORY" || post.kind === "VIDEO") return post.kind;
    return files > 1 ? "CAROUSEL" : "IMAGE";
  }

  private target(t: PubTarget, post: PubPost, token: string): PublishTarget {
    return { network: t.network, externalId: t.externalId, accessToken: token, caption: t.captionOverride ?? post.captionBase };
  }

  private async runTarget(orgId: string, post: PubPost, t: PubTarget, allowUnknown: boolean): Promise<void> {
    const live = post.media.filter((m) => m.deletedAt === null).sort((x, y) => (x.sortOrder ?? 0) - (y.sortOrder ?? 0));
    const token = t.accountStatus === "CONNECTED" && t.tokenEnc !== null ? openToken(t.tokenEnc) : null;
    if (live.length === 0) return; // sin archivo no hay nada que publicar; la cuenta no tiene la culpa
    if (token === null) {
      // Sin acceso válido: no se publica ni se consume intento.
      if (t.accountStatus === "CONNECTED") await this.markReconnect(orgId, t);
      else await this.d.db.notifyReconnect(orgId, { id: t.accountId, name: t.accountName }).catch((e) => this.report("notify", e));
      return;
    }
    const claim = (this.d.newToken ?? (() => crypto.randomUUID()))();
    if (!(await this.d.db.claimTarget(orgId, t.id, claim, this.now(), allowUnknown))) return; // otra solicitud ya lo tomó
    const format = this.formatOf(post, live.length);
    const target = this.target(t, post, token);
    let r: StartResult;
    try {
      if (format === "IMAGE") {
        const step = await this.d.provider.publishStep(target, { url: live[0].url });
        r = step.ok ? { state: "DONE", externalPostId: step.externalPostId, permalink: step.permalink } : { state: "FAILED", reason: step.reason, retriable: step.retriable, outcomeUnknown: step.outcomeUnknown, reconnect: step.reconnect, ...(step.detail ? { detail: step.detail } : {}) };
      } else {
        r = await this.d.provider.start(target, { format, media: live.map((m) => ({ url: m.url, kind: m.kind === "VIDEO" ? "VIDEO" : "IMAGE" })) });
      }
    } catch (e) {
      this.report("provider", e);
      r = { state: "FAILED", reason: "Error interno al publicar. Intenta de nuevo.", retriable: true, outcomeUnknown: false, reconnect: false };
    }
    const at = this.now();
    if (r.state === "DONE") {
      await this.d.db.finishTarget(orgId, t.id, claim, { status: "PUBLISHED", externalPostId: r.externalPostId, permalink: r.permalink, error: null, outcomeUnknown: false, attempts: t.attempts + 1, at, failKind: null, nextCheckAt: null });
    } else if (r.state === "PROCESSING") {
      // Enviado: la red lo procesa. Se consulta en la siguiente llamada del cron; nada se espera dentro de esta petición.
      await this.d.db.markProcessing(orgId, t.id, claim, { containerId: r.containerId, nextCheckAt: at, attempts: t.attempts + 1, startedAt: at });
    } else {
      await this.settle(orgId, post, t, claim, r, "send", [token]);
    }
  }

  /** Cierra un intento fallido: según la clase del fallo programa un reintento, lo da por definitivo o pide reconectar. */
  private async settle(orgId: string, post: PubPost, t: PubTarget, claim: string, r: { reason: string; retriable: boolean; outcomeUnknown: boolean; reconnect: boolean; detail?: MetaErrorDetail }, phase: "send" | "process", secrets: string[] = []): Promise<void> {
    const at = this.now();
    // Texto corto y detalle: ambos sin credenciales (patrones conocidos y el token literal de la cuenta).
    const reason = redact(String(scrub(r.reason)), secrets).slice(0, 500);
    const errorDetail = serializeDetail(r.detail, secrets);
    const notifyFinal = () => this.d.db.notifyPostFailed(orgId, { postId: post.id, accountName: t.accountName, reason }).catch((e) => this.report("notify-failed", e));
    if (r.reconnect) {
      if (phase === "send") {
        await this.d.db.finishTarget(orgId, t.id, claim, { status: "PENDING", error: reason, errorDetail, outcomeUnknown: false, attempts: t.attempts, at });
      } else {
        await this.d.db.finishTarget(orgId, t.id, claim, { status: "FAILED", error: reason, errorDetail, outcomeUnknown: false, attempts: t.attempts, at, failKind: "RECONNECT", nextCheckAt: null });
      }
      await this.markReconnect(orgId, t);
      return;
    }
    if (r.outcomeUnknown) {
      await this.d.db.finishTarget(orgId, t.id, claim, { status: "FAILED", error: reason, errorDetail, outcomeUnknown: true, attempts: phase === "send" ? t.attempts + 1 : t.attempts, at, failKind: "UNKNOWN", nextCheckAt: null });
      await this.tryAudit(orgId, "OUTCOME_UNKNOWN", { targetId: t.id, detail: { postId: post.id, accountId: t.accountId, motivo: "la red no confirmó" } });
      return;
    }
    if (!r.retriable) {
      // No reintentable: se agotan los intentos para que el archivo pueda borrarse y no se ofrezca reintentar.
      await this.d.db.finishTarget(orgId, t.id, claim, { status: "FAILED", error: reason, errorDetail, outcomeUnknown: false, attempts: MAX_ATTEMPTS, at, failKind: "PERMANENT", nextCheckAt: null });
      await notifyFinal();
      return;
    }
    const attempts = t.attempts + 1;
    const d = nextRetry({ attempts, retriable: true, outcomeUnknown: false }, at);
    await this.d.db.finishTarget(orgId, t.id, claim, { status: "FAILED", error: reason, errorDetail, outcomeUnknown: false, attempts, at, failKind: "TRANSIENT", nextCheckAt: d.final ? null : d.at });
    if (d.final) await notifyFinal();
  }

  /** Un destino que la red está procesando: consulta y, si ya terminó, publica. Lo llama el cron; es seguro repetirlo y solaparlo. */
  async continueTarget(orgId: string, postId: string, targetId: string): Promise<Result> {
    const post = await this.d.db.getPost(orgId, postId);
    const t = post?.targets.find((x) => x.id === targetId);
    if (!post || !t) return notFound();
    if (t.status !== "PROCESSING" || !t.containerId) return { status: 409, body: { code: "not_processing", message: "Esta cuenta no está procesando ningún archivo." } };
    const now = this.now();
    if (t.nextCheckAt && t.nextCheckAt.getTime() > now.getTime()) return { status: 200, body: { waiting: true } };
    const claim = (this.d.newToken ?? (() => crypto.randomUUID()))();
    if (!(await this.d.db.claimCheck(orgId, t.id, claim, now))) return { status: 409, body: { code: "busy", message: "Esta cuenta ya se está revisando." } };
    try {
      await this.advance(orgId, post, t, claim);
    } catch (e) {
      this.report("continue", e); // el destino queda CLAIMED: si nadie lo retoma, `reapStale` lo marca incierto en 5 min
    }
    return this.finalize(orgId, postId);
  }

  private async advance(orgId: string, post: PubPost, t: PubTarget, claim: string): Promise<void> {
    const containerId = t.containerId as string;
    const token = t.accountStatus === "CONNECTED" && t.tokenEnc !== null ? openToken(t.tokenEnc) : null;
    if (token === null) return this.settle(orgId, post, t, claim, { reason: "La cuenta perdió el acceso mientras la red procesaba el archivo. Vuelve a conectarla y reintenta.", retriable: false, outcomeUnknown: false, reconnect: true }, "process");
    const target = this.target(t, post, token);
    let c: CheckResult;
    try {
      c = await this.d.provider.check(target, containerId);
    } catch (e) {
      this.report("check", e);
      c = { state: "FAILED", reason: "No se pudo consultar a la red.", retriable: true, outcomeUnknown: false, reconnect: false };
    }
    if (c.state === "IN_PROGRESS") return this.keepProcessing(orgId, post, t, claim);
    if (c.state === "FAILED") {
      // Un problema al CONSULTAR no es un problema del archivo: se vuelve a mirar sin gastar intentos.
      if (c.retriable && !c.reconnect && !c.outcomeUnknown) return this.keepProcessing(orgId, post, t, claim);
      return this.settle(orgId, post, t, claim, c, "process", [token]);
    }
    let f: StepResult;
    try {
      f = await this.d.provider.finish(target, containerId);
    } catch (e) {
      this.report("finish", e);
      f = { ok: false, reason: "Meta no confirmó si la publicación se hizo.", retriable: false, outcomeUnknown: true, reconnect: false };
    }
    if (f.ok) {
      await this.d.db.finishTarget(orgId, t.id, claim, { status: "PUBLISHED", externalPostId: f.externalPostId, permalink: f.permalink, error: null, outcomeUnknown: false, attempts: t.attempts, at: this.now(), failKind: null, nextCheckAt: null });
      return;
    }
    if (f.retriable && !f.reconnect && !f.outcomeUnknown) return this.keepProcessing(orgId, post, t, claim); // listo pero sin publicar: se intenta cerrar en la siguiente pasada
    return this.settle(orgId, post, t, claim, f, "process", [token]);
  }

  /** Sigue procesando: se vuelve a mirar en 5 min, salvo que ya pasaron 30 min desde el envío. */
  private async keepProcessing(orgId: string, post: PubPost, t: PubTarget, claim: string): Promise<void> {
    const now = this.now();
    const started = (t.lastAttemptAt ?? now).getTime();
    if (now.getTime() - started >= PROCESSING_TIMEOUT_MS) {
      return this.settle(orgId, post, t, claim, { reason: "La red tardó demasiado en procesar el archivo. Vuelve a publicarlo.", retriable: false, outcomeUnknown: false, reconnect: false }, "process");
    }
    await this.d.db.markProcessing(orgId, t.id, claim, { containerId: t.containerId as string, nextCheckAt: new Date(now.getTime() + CHECK_EVERY_MS), attempts: t.attempts });
  }

  /** Reintento automático: un destino con fallo pasajero cuya espera ya se cumplió. Lo incierto y lo permanente nunca llegan aquí. */
  async runDueTarget(orgId: string, postId: string, targetId: string): Promise<Result> {
    const post = await this.d.db.getPost(orgId, postId);
    const t = post?.targets.find((x) => x.id === targetId);
    if (!post || !t) return notFound();
    const now = this.now();
    const due = t.status === "FAILED" && t.failKind === "TRANSIENT" && !t.outcomeUnknown && t.attempts < MAX_ATTEMPTS && t.nextCheckAt != null && t.nextCheckAt.getTime() <= now.getTime();
    if (!due) return { status: 409, body: { code: "not_due", message: "Esta cuenta no tiene un reintento pendiente." } };
    await this.d.db.setPostStatus(orgId, postId, "PUBLISHING", null);
    await this.runTarget(orgId, post, t, false).catch((e) => this.report("target", e));
    return this.finalize(orgId, postId);
  }

  private async markReconnect(orgId: string, t: PubTarget) {
    await this.d.db.setAccountStatus(orgId, t.accountId, "RECONNECT_NEEDED");
    await this.d.db.notifyReconnect(orgId, { id: t.accountId, name: t.accountName }).catch((e) => this.report("notify", e));
  }

  /** Recalcula el estado del post y borra el archivo cuando todos los destinos terminaron. */
  private async finalize(orgId: string, postId: string): Promise<Result> {
    const post = await this.d.db.getPost(orgId, postId);
    if (!post) return notFound();
    const published = post.targets.filter((t) => t.status === "PUBLISHED").length;
    const now = this.now();
    const processing = post.targets.some((t) => t.status === "PROCESSING");
    const retryPending = post.targets.some((t) => t.status === "FAILED" && t.failKind === "TRANSIENT" && t.nextCheckAt != null && retryWindowOpen({ status: "FAILED", attempts: t.attempts, lastAttemptAt: t.lastAttemptAt, failKind: "TRANSIENT" }, now));
    const status = processing ? "PROCESSING" : retryPending ? "PUBLISHING" : published === post.targets.length ? "PUBLISHED" : published > 0 ? "PARTIAL" : "FAILED";
    const inFlight = post.targets.some((t) => t.status === "CLAIMED");
    if (!inFlight && status !== post.status) await this.d.db.setPostStatus(orgId, postId, status, status === "PUBLISHED" ? this.now() : null);
    // Un fallo aquí no debe deshacer lo publicado ni impedir borrar el archivo: se registra y se sigue.
    if (!inFlight && pieceStatusAfter({ postStatus: status, contentItemId: post.contentItemId }) && post.contentItemId) {
      await this.d.db.markContentUploaded(orgId, post.contentItemId, now).catch((e) => this.report("calendar", e));
    }
    if (mediaDeletable({ targets: post.targets.map((t) => ({ status: t.status as TargetStatus, attempts: t.attempts, lastAttemptAt: t.lastAttemptAt, failKind: t.failKind as FailKind | null | undefined })) }, now)) {
      for (const m of post.media.filter((x) => x.deletedAt === null)) {
        try {
          await this.d.storage.delete(m.r2Key);
          await this.d.quota.release(orgId, m.id);
        } catch (e) {
          this.report("delete", e); // queda el respaldo de 7 días del bucket
        }
      }
    }
    return {
      status: 200,
      body: {
        status,
        targets: post.targets.map((t) => ({ id: t.id, accountId: t.accountId, status: t.status, permalink: t.permalink, error: t.error, outcomeUnknown: t.outcomeUnknown })),
      },
    };
  }
}
