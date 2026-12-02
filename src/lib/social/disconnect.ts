import type { StorageProvider } from "./storage/types";

export type AuditEvent = "ACCOUNT_DISCONNECTED" | "META_DATA_DELETION" | "META_DEAUTHORIZE" | "CLIENT_PURGED" | "OUTCOME_UNKNOWN";
export type AuditData = { targetId?: string; detail: Record<string, unknown> };
export interface AuditSink {
  insertAudit(row: { organizationId: string; targetId: string | null; event: AuditEvent; detail: unknown }): Promise<void>;
}

const SECRET_KEY = /token|secret|authorization|password|signature/i;

/** Copia sin ninguna clave que parezca una credencial, también dentro de objetos y listas. */
export function scrub(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(scrub);
  if (v && typeof v === "object") {
    return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([k]) => !SECRET_KEY.test(k)).map(([k, x]) => [k, scrub(x)]));
  }
  return v;
}

/** Registro de auditoría sin tokens ni contenido de publicaciones. */
export async function audit(sink: AuditSink, orgId: string, event: AuditEvent, data: AuditData): Promise<void> {
  await sink.insertAudit({ organizationId: orgId, targetId: data.targetId ?? null, event, detail: scrub(data.detail) });
}

export interface DisconnectDb {
  findAccount(orgId: string, accountId: string): Promise<{ id: string; network: string; name: string } | null>;
  postsOfAccount(orgId: string, accountId: string): Promise<{ postId: string; otherTargets: number }[]>;
  mediaOfPosts(orgId: string, postIds: string[]): Promise<{ id: string; r2Key: string }[]>;
  deleteTargets(orgId: string, accountId: string): Promise<void>;
  deleteOrphanPosts(orgId: string, postIds: string[]): Promise<void>;
  deleteAccount(orgId: string, accountId: string): Promise<void>;
}

export interface DisconnectDeps {
  db: DisconnectDb;
  storage: StorageProvider;
  quota: { release(orgId: string, mediaId: string): Promise<unknown> };
  audit: (orgId: string, event: AuditEvent, data: AuditData) => Promise<void>;
  onError?: (where: string, e: unknown) => void;
}

type Result = { status: number; body: Record<string, unknown> };

export class DisconnectService {
  private readonly d: DisconnectDeps;
  constructor(deps: DisconnectDeps) {
    this.d = deps;
  }

  /** Borra archivos (y libera espacio), envíos, posts que quedan sin destino y la cuenta. Si el almacenamiento falla lanza antes de tocar la BD. */
  async deleteAccountCascade(orgId: string, accountId: string): Promise<{ deletedMedia: number }> {
    const posts = await this.d.db.postsOfAccount(orgId, accountId);
    const orphans = posts.filter((p) => p.otherTargets === 0).map((p) => p.postId);
    const media = orphans.length ? await this.d.db.mediaOfPosts(orgId, orphans) : [];
    for (const m of media) {
      await this.d.storage.delete(m.r2Key); // idempotente; si falla, se aborta y se reintenta entero
      await this.d.quota.release(orgId, m.id);
    }
    await this.d.db.deleteTargets(orgId, accountId);
    if (orphans.length) await this.d.db.deleteOrphanPosts(orgId, orphans);
    await this.d.db.deleteAccount(orgId, accountId);
    return { deletedMedia: media.length };
  }

  async disconnect(i: { orgId: string; role: string | null | undefined; accountId: string }): Promise<Result> {
    if (i.role !== "OWNER" && i.role !== "ADMIN") return { status: 403, body: { error: "Solo el dueño o un administrador puede desconectar cuentas." } };
    const account = await this.d.db.findAccount(i.orgId, i.accountId);
    if (!account) return { status: 404, body: { error: "No encontrado" } };
    let deletedMedia: number;
    try {
      ({ deletedMedia } = await this.deleteAccountCascade(i.orgId, i.accountId));
    } catch (e) {
      (this.d.onError ?? ((w, err) => console.error(`[social/disconnect] ${w}:`, err instanceof Error ? err.name : "error")))("cascade", e);
      return { status: 502, body: { error: "No se pudieron borrar los archivos. La cuenta sigue conectada; intenta de nuevo." } };
    }
    try {
      await this.d.audit(i.orgId, "ACCOUNT_DISCONNECTED", { detail: { accountId: i.accountId, network: account.network, name: account.name, deletedMedia } });
    } catch (e) {
      (this.d.onError ?? (() => {}))("audit", e);
    }
    return { status: 200, body: { ok: true } };
  }
}
