// @ts-expect-error Node runner requires an explicit extension.
import { openToken } from "./token-vault.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { MAX_ATTEMPTS, mediaDeletable, retryWindowOpen } from "./rules/retention.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { scrub } from "./disconnect.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { validateImage } from "./rules/image.ts";
import type { AuditData, AuditEvent } from "./disconnect";
import type { StorageProvider } from "./storage/types";
import type { PublishMedia, PublishTarget, StepResult } from "./providers/meta";

export type TargetStatus = "PENDING" | "CLAIMED" | "PUBLISHED" | "FAILED";
export type PubTarget = {
  id: string; accountId: string; network: string; externalId: string; accountName: string; accountStatus: string; tokenEnc: string | null;
  status: string; attempts: number; lastAttemptAt: Date | null; outcomeUnknown: boolean; permalink: string | null; error: string | null; captionOverride: string | null;
};
export type PubPost = {
  id: string; clientId: string; captionBase: string; status: string; targets: PubTarget[];
  media: { id: string; url: string; r2Key: string; deletedAt: Date | null }[];
};
export type FinishInput = { status: TargetStatus; externalPostId?: string; permalink?: string; error?: string | null; outcomeUnknown: boolean; attempts: number; at: Date };

export interface PublisherDb {
  /** Valida dentro de la organización y del cliente (cuentas y medio) y crea el post con sus destinos; `ok:false` si algo no cuadra. */
  createPost(i: { orgId: string; clientId: string; userId: string; caption: string; accounts: { accountId: string; caption?: string }[]; mediaId: string; scheduledAt?: Date | null }): Promise<{ ok: true; postId: string } | { ok: false }>;
  /** Datos del medio elegible (confirmado, sin publicar, de esa organización y cliente) o `null`. */
  mediaInfo(orgId: string, clientId: string, mediaId: string): Promise<{ contentType: string; bytes: number; width: number | null; height: number | null } | null>;
  /** Redes de las cuentas pedidas; `null` si alguna no es de esa organización y cliente. */
  accountNetworks(orgId: string, clientId: string, accountIds: string[]): Promise<string[] | null>;
  /** Programada → borrador de forma atómica (solo gana quien la encuentre aún SCHEDULED). */
  reopenScheduled(orgId: string, postId: string): Promise<boolean>;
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
}

export interface PublisherDeps {
  db: PublisherDb;
  provider: { publishStep(t: PublishTarget, m: PublishMedia): Promise<StepResult> };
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

  async create(i: { orgId: string; clientId: string; userId: string; caption: string; accounts: { accountId: string; caption?: string }[]; mediaId: string; scheduledAt?: Date | null }): Promise<Result> {
    const ids = i.accounts.map((a) => a.accountId);
    const [media, networks] = await Promise.all([this.d.db.mediaInfo(i.orgId, i.clientId, i.mediaId), this.d.db.accountNetworks(i.orgId, i.clientId, ids)]);
    if (!media || !networks) return notFound();
    // Las reglas de cada red se revalidan aquí: la confirmación del medio pudo hacerse con otras cuentas.
    const check = validateImage({ contentType: media.contentType, bytes: media.bytes, width: media.width ?? 0, height: media.height ?? 0 }, [...new Set(networks)] as ("INSTAGRAM" | "FACEBOOK")[]);
    if (!check.ok) return { status: 422, body: { code: check.code, message: check.message } };
    if (i.scheduledAt != null) {
      const t = i.scheduledAt.getTime();
      const now = this.now().getTime();
      if (!Number.isFinite(t) || t <= now) return { status: 422, body: { code: "schedule", message: "Elige una fecha y hora futuras." } };
      if (t > now + MAX_SCHEDULE_MS) return { status: 422, body: { code: "schedule", message: "Solo se puede programar hasta con 60 días de anticipación." } };
    }
    const r = await this.d.db.createPost(i);
    return r.ok ? { status: 200, body: { postId: r.postId } } : notFound();
  }

  /** Destinos «en curso» por más de 5 min: no se sabe si publicaron. Quedan FAILED con resultado incierto (piden confirmación). */
  async reapStale(orgId: string): Promise<number> {
    const stale = await this.d.db.staleClaimed(orgId, new Date(this.now().getTime() - STALE_CLAIM_MS));
    let n = 0;
    const posts = new Set<string>();
    for (const s of stale) {
      if (!s.claimToken) continue;
      await this.d.db.finishTarget(orgId, s.id, s.claimToken, { status: "FAILED", error: "No se supo si la publicación se hizo. Revisa la red antes de reintentar.", outcomeUnknown: true, attempts: s.attempts + 1, at: this.now() });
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

  async retryTarget(orgId: string, postId: string, targetId: string, o: { confirm?: boolean }): Promise<Result> {
    await this.reapStale(orgId);
    const post = await this.d.db.getPost(orgId, postId);
    const t = post?.targets.find((x) => x.id === targetId);
    if (!post || !t) return notFound();
    if (t.status === "PUBLISHED") return { status: 409, body: { code: "already_published", message: "Esta cuenta ya publicó." } };
    if (t.status === "CLAIMED") return { status: 409, body: { code: "busy", message: "Esta cuenta está publicando ahora mismo." } };
    if (t.outcomeUnknown && !o.confirm) {
      return { status: 409, body: { code: "confirm_needed", message: "No se supo si esta cuenta publicó. Revisa la red; si no aparece, confirma para reintentar." } };
    }
    if (t.status === "FAILED" && !retryWindowOpen({ status: "FAILED", attempts: t.attempts, lastAttemptAt: t.lastAttemptAt }, this.now())) {
      return { status: 409, body: { code: "closed", message: "Ya no se puede reintentar esta cuenta (3 intentos o 7 días)." } };
    }
    if (post.media.every((m) => m.deletedAt !== null)) {
      return { status: 409, body: { code: "media_gone", message: "La imagen ya se borró. Vuelve a subirla para publicar de nuevo." } };
    }
    await this.d.db.setPostStatus(orgId, postId, "PUBLISHING", null);
    await this.runTarget(orgId, post, t, o.confirm === true).catch((e) => this.report("target", e));
    return this.finalize(orgId, postId);
  }

  private async runTarget(orgId: string, post: PubPost, t: PubTarget, allowUnknown: boolean): Promise<void> {
    const media = post.media.find((m) => m.deletedAt === null);
    const token = t.accountStatus === "CONNECTED" && t.tokenEnc !== null ? openToken(t.tokenEnc) : null;
    if (!media) return; // sin imagen no hay nada que publicar; la cuenta no tiene la culpa
    if (token === null) {
      // Sin acceso válido: no se publica ni se consume intento.
      if (t.accountStatus === "CONNECTED") await this.markReconnect(orgId, t);
      else await this.d.db.notifyReconnect(orgId, { id: t.accountId, name: t.accountName }).catch((e) => this.report("notify", e));
      return;
    }
    const claim = (this.d.newToken ?? (() => crypto.randomUUID()))();
    if (!(await this.d.db.claimTarget(orgId, t.id, claim, this.now(), allowUnknown))) return; // otra solicitud ya lo tomó
    let r: StepResult;
    try {
      r = await this.d.provider.publishStep({ network: t.network, externalId: t.externalId, accessToken: token, caption: t.captionOverride ?? post.captionBase }, { url: media.url });
    } catch (e) {
      this.report("provider", e);
      r = { ok: false, reason: "Error interno al publicar. Intenta de nuevo.", retriable: true, outcomeUnknown: false, reconnect: false };
    }
    const at = this.now();
    if (r.ok) {
      await this.d.db.finishTarget(orgId, t.id, claim, { status: "PUBLISHED", externalPostId: r.externalPostId, permalink: r.permalink, error: null, outcomeUnknown: false, attempts: t.attempts + 1, at });
      return;
    }
    const reason = String(scrub(r.reason)).slice(0, 500);
    if (r.reconnect) {
      await this.d.db.finishTarget(orgId, t.id, claim, { status: "PENDING", error: reason, outcomeUnknown: false, attempts: t.attempts, at });
      await this.markReconnect(orgId, t);
      return;
    }
    // No reintentable: se agotan los intentos para que el archivo pueda borrarse y no se ofrezca reintentar.
    const attempts = r.retriable || r.outcomeUnknown ? t.attempts + 1 : MAX_ATTEMPTS;
    await this.d.db.finishTarget(orgId, t.id, claim, { status: "FAILED", error: reason, outcomeUnknown: r.outcomeUnknown, attempts, at });
    if (r.outcomeUnknown) await this.tryAudit(orgId, "OUTCOME_UNKNOWN", { targetId: t.id, detail: { postId: post.id, accountId: t.accountId, motivo: "la red no confirmó" } });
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
    const status = published === post.targets.length ? "PUBLISHED" : published > 0 ? "PARTIAL" : "FAILED";
    const inFlight = post.targets.some((t) => t.status === "CLAIMED");
    if (!inFlight && status !== post.status) await this.d.db.setPostStatus(orgId, postId, status, status === "PUBLISHED" ? this.now() : null);
    if (mediaDeletable({ targets: post.targets.map((t) => ({ status: t.status as TargetStatus, attempts: t.attempts, lastAttemptAt: t.lastAttemptAt })) }, this.now())) {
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
