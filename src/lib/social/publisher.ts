// @ts-expect-error Node runner requires an explicit extension.
import { openToken } from "./token-vault.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { MAX_ATTEMPTS, mediaDeletable, retryWindowOpen } from "./rules/retention.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { scrub } from "./disconnect.ts";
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
  createPost(i: { orgId: string; clientId: string; userId: string; caption: string; accounts: { accountId: string; caption?: string }[]; mediaId: string }): Promise<{ ok: true; postId: string } | { ok: false }>;
  getPost(orgId: string, postId: string): Promise<PubPost | null>;
  /** Reclamo atómico: solo uno gana (PENDING o FAILED → CLAIMED). */
  claimTarget(orgId: string, targetId: string, claimToken: string, now: Date): Promise<boolean>;
  finishTarget(orgId: string, targetId: string, claimToken: string, r: FinishInput): Promise<void>;
  setAccountStatus(orgId: string, accountId: string, status: "RECONNECT_NEEDED"): Promise<void>;
  setPostStatus(orgId: string, postId: string, status: string, publishedAt: Date | null): Promise<void>;
  staleClaimed(orgId: string, before: Date): Promise<{ id: string; postId: string; accountId: string; claimToken: string | null; attempts: number }[]>;
  notifyReconnect(orgId: string, accountName: string): Promise<void>;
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

  async create(i: { orgId: string; clientId: string; userId: string; caption: string; accounts: { accountId: string; caption?: string }[]; mediaId: string }): Promise<Result> {
    const r = await this.d.db.createPost(i);
    return r.ok ? { status: 200, body: { postId: r.postId } } : notFound();
  }

  /** Destinos «en curso» por más de 5 min: no se sabe si publicaron. Quedan FAILED con resultado incierto (piden confirmación). */
  async reapStale(orgId: string): Promise<number> {
    const stale = await this.d.db.staleClaimed(orgId, new Date(this.now().getTime() - STALE_CLAIM_MS));
    let n = 0;
    for (const s of stale) {
      if (!s.claimToken) continue;
      await this.d.db.finishTarget(orgId, s.id, s.claimToken, { status: "FAILED", error: "No se supo si la publicación se hizo. Revisa la red antes de reintentar.", outcomeUnknown: true, attempts: s.attempts, at: this.now() });
      await this.tryAudit(orgId, "OUTCOME_UNKNOWN", { targetId: s.id, detail: { postId: s.postId, accountId: s.accountId, motivo: "envío sin respuesta" } });
      n++;
    }
    return n;
  }

  async publish(orgId: string, postId: string): Promise<Result> {
    await this.reapStale(orgId);
    const post = await this.d.db.getPost(orgId, postId);
    if (!post) return notFound();
    await Promise.all(post.targets.filter((t) => t.status === "PENDING").map((t) => this.runTarget(orgId, post, t)));
    return this.finalize(orgId, postId);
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
    await this.runTarget(orgId, post, t);
    return this.finalize(orgId, postId);
  }

  private async runTarget(orgId: string, post: PubPost, t: PubTarget): Promise<void> {
    const media = post.media.find((m) => m.deletedAt === null);
    const token = t.accountStatus === "CONNECTED" && t.tokenEnc !== null ? openToken(t.tokenEnc) : null;
    if (token === null || !media) {
      // Sin acceso válido o sin imagen: no se publica ni se consume intento.
      if (t.accountStatus === "CONNECTED") await this.markReconnect(orgId, t);
      else await this.d.db.notifyReconnect(orgId, t.accountName).catch((e) => this.report("notify", e));
      return;
    }
    const claim = (this.d.newToken ?? (() => crypto.randomUUID()))();
    if (!(await this.d.db.claimTarget(orgId, t.id, claim, this.now()))) return; // otra solicitud ya lo tomó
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
    await this.d.db.notifyReconnect(orgId, t.accountName).catch((e) => this.report("notify", e));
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
