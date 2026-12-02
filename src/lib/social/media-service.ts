import type { StorageProvider } from "./storage/types";
// @ts-expect-error Node runner requires an explicit extension.
import { readImageSize, validateImage, type SocialNetwork } from "./rules/image.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { isAbandonedUpload, ABANDONED_UPLOAD_MS } from "./rules/retention.ts";

export type MediaRecord = {
  id: string;
  contentClientId: string;
  r2Key: string;
  bytes: number;
  contentType: string;
  width: number | null;
  height: number | null;
  postId: string | null;
  postStatus: string | null;
  createdAt: Date;
  confirmedAt: Date | null;
  deletedAt: Date | null;
};
export type AbandonedCandidate = { id: string; r2Key: string; createdAt: Date; postId: string | null; postStatus: string | null; deletedAt: Date | null };

export interface MediaDb {
  findClient(orgId: string, clientId: string): Promise<{ id: string } | null>;
  findAccounts(orgId: string, clientId: string, ids: string[]): Promise<{ id: string; network: SocialNetwork }[]>;
  findMedia(orgId: string, mediaId: string): Promise<MediaRecord | null>;
  confirmMedia(mediaId: string, data: { bytes: number; width: number; height: number; at: Date }): Promise<void>;
  listAbandonedCandidates(orgId: string, cutoff: Date, take: number): Promise<AbandonedCandidate[]>;
  retainedBytes(orgId: string): Promise<number>;
  deleteDraftPost(orgId: string, postId: string): Promise<void>;
}
export interface MediaQuota {
  reserve(i: { orgId: string; contentClientId: string; r2Key: string; url: string; contentType: string; bytes: number }): Promise<
    { ok: true; mediaId: string } | { ok: false; free: number; retainedBy: { postId: string | null; bytes: number }[] }
  >;
  release(orgId: string, mediaId: string): Promise<void>;
  getUsage(orgId: string): Promise<{ used: number; max: number; percent: number }>;
}
export type MediaDeps = {
  db: MediaDb;
  storage: StorageProvider;
  quota: MediaQuota;
  publicBaseUrl: string;
  now?: () => Date;
  newId?: () => string;
  onError?: (where: string, e: unknown) => void;
};
export type Result<T> = { status: number; body: T };

const PRESIGN_TTL_SECONDS = 600;
const HEAD_BYTES = 1024 * 1024; // alcanza el marcador SOF de un JPEG con EXIF/XMP/ICC grandes
const CLEANUP_BATCH = 50;
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png" };

const notFound = (): Result<{ error: string }> => ({ status: 404, body: { error: "No encontrado" } });
const fail422 = (code: string, message: string): Result<{ code: string; message: string }> => ({ status: 422, body: { code, message } });

/**
 * Lógica de los medios del Social Hub (presign, confirm, descartar, uso, limpieza perezosa).
 * Devuelve `{status, body}` para que las rutas solo traduzcan a HTTP. Todo se acota a `orgId`.
 */
export class MediaService {
  private readonly d: MediaDeps;
  constructor(deps: MediaDeps) {
    this.d = deps;
  }
  private now() {
    return this.d.now?.() ?? new Date();
  }
  private report(where: string, e: unknown) {
    (this.d.onError ?? ((w, err) => console.error(`[social/media] ${w}:`, err instanceof Error ? err.message : "error")))(where, e);
  }

  /** Cuentas del cliente; `null` si alguna no existe en la organización/cliente (sin revelar cuál). */
  private async networksOf(orgId: string, clientId: string, accountIds: string[]): Promise<SocialNetwork[] | null> {
    const unique = [...new Set(accountIds)];
    if (unique.length === 0) return null;
    const found = await this.d.db.findAccounts(orgId, clientId, unique);
    if (found.length !== unique.length) return null;
    return [...new Set(found.map((a) => a.network))];
  }

  async presign(i: { orgId: string; clientId: string; contentType: string; bytes: number; accountIds: string[] }): Promise<Result<Record<string, unknown>>> {
    if (!(await this.d.db.findClient(i.orgId, i.clientId))) return notFound();
    if (i.accountIds.length === 0) return fail422("accounts", "Elige al menos una cuenta destino.");
    const networks = await this.networksOf(i.orgId, i.clientId, i.accountIds);
    if (!networks) return notFound();
    // Aún no hay imagen que medir: dimensiones neutras (1080×1080) para que solo falle por formato o peso.
    const pre = validateImage({ contentType: i.contentType, bytes: i.bytes, width: 1080, height: 1080 }, networks);
    if (!pre.ok) return fail422(pre.code, pre.message);

    await this.cleanupAbandoned(i.orgId); // libera lo abandonado antes de decidir si cabe

    const key = `social/${i.orgId}/${i.clientId}/${(this.d.newId ?? (() => crypto.randomUUID()))()}.${EXT[i.contentType.toLowerCase()] ?? "bin"}`;
    const reserved = await this.d.quota.reserve({
      orgId: i.orgId,
      contentClientId: i.clientId,
      r2Key: key,
      url: `${this.d.publicBaseUrl.replace(/\/$/, "")}/${key}`,
      contentType: i.contentType.toLowerCase(),
      bytes: i.bytes,
    });
    if (!reserved.ok) return { status: 409, body: { code: "quota", free: reserved.free, retainedBy: reserved.retainedBy } };
    try {
      const signed = await this.d.storage.presignPut(key, i.contentType.toLowerCase(), i.bytes, PRESIGN_TTL_SECONDS);
      const usage = await this.d.quota.getUsage(i.orgId);
      return { status: 200, body: { mediaId: reserved.mediaId, uploadUrl: signed.url, headers: signed.headers, free: Math.max(0, usage.max - usage.used), used: usage.used } };
    } catch (e) {
      this.report("presign", e);
      await this.d.quota.release(i.orgId, reserved.mediaId);
      return { status: 502, body: { error: "No se pudo preparar la subida. Intenta de nuevo." } };
    }
  }

  /** Borra el archivo y libera el espacio; si el almacenamiento falla, la fila se conserva (la limpieza la reintentará). */
  private async dropMedia(orgId: string, m: { id: string; r2Key: string }): Promise<boolean> {
    try {
      await this.d.storage.delete(m.r2Key);
    } catch (e) {
      this.report("delete", e);
      return false;
    }
    await this.d.quota.release(orgId, m.id);
    return true;
  }

  async confirm(i: { orgId: string; mediaId: string; accountIds?: string[] }): Promise<Result<Record<string, unknown>>> {
    const m = await this.d.db.findMedia(i.orgId, i.mediaId);
    if (!m || m.deletedAt) return notFound();
    // Sin cuentas destino no hay contra qué validar (AC7): se exige siempre.
    if (!i.accountIds || i.accountIds.length === 0) return fail422("accounts", "Elige al menos una cuenta destino.");
    const networks = await this.networksOf(i.orgId, m.contentClientId, i.accountIds);
    if (!networks) return notFound();
    if (m.confirmedAt && m.width && m.height) {
      const again = validateImage({ contentType: m.contentType.toLowerCase(), bytes: m.bytes, width: m.width, height: m.height }, networks);
      if (!again.ok) {
        await this.dropMedia(i.orgId, m);
        return fail422(again.code, again.message);
      }
      return { status: 200, body: { width: m.width, height: m.height, bytes: m.bytes } };
    }

    const head = await this.d.storage.head(m.r2Key);
    if (!head) return { status: 409, body: { code: "not_uploaded", message: "El archivo aún no se subió. Vuelve a intentarlo." } };
    if (head.bytes > m.bytes) {
      await this.dropMedia(i.orgId, m);
      return fail422("size", "El archivo pesa más de lo declarado. Súbelo de nuevo.");
    }
    if (head.bytes === 0) {
      await this.dropMedia(i.orgId, m);
      return fail422("unreadable", "El archivo llegó vacío. Súbelo de nuevo.");
    }
    const bytes = await this.d.storage.getRange(m.r2Key, 0, Math.min(head.bytes, HEAD_BYTES) - 1);
    const size = readImageSize(bytes);
    if (!size) {
      await this.dropMedia(i.orgId, m);
      return fail422("unreadable", "No se pudo leer la imagen. Prueba con otro archivo JPEG o PNG.");
    }
    const declaredType = m.contentType.toLowerCase();
    if (`image/${size.type}` !== declaredType) {
      await this.dropMedia(i.orgId, m);
      return fail422("format", "El contenido del archivo no coincide con su formato. Expórtalo de nuevo como JPEG o PNG.");
    }
    const check = validateImage({ contentType: declaredType, bytes: head.bytes, width: size.width, height: size.height }, networks);
    if (!check.ok) {
      await this.dropMedia(i.orgId, m);
      return fail422(check.code, check.message);
    }
    await this.d.db.confirmMedia(m.id, { bytes: head.bytes, width: size.width, height: size.height, at: this.now() });
    return { status: 200, body: { width: size.width, height: size.height, bytes: head.bytes } };
  }

  async discard(i: { orgId: string; mediaId: string }): Promise<Result<Record<string, unknown>>> {
    const m = await this.d.db.findMedia(i.orgId, i.mediaId);
    if (!m || m.deletedAt) return notFound();
    if (m.postId && m.postStatus !== "DRAFT") return { status: 409, body: { code: "in_use", message: "Esta imagen pertenece a una publicación en curso o ya enviada." } };
    if (!(await this.dropMedia(i.orgId, m))) return { status: 502, body: { error: "No se pudo borrar el archivo. Intenta de nuevo." } };
    if (m.postId) await this.d.db.deleteDraftPost(i.orgId, m.postId);
    return { status: 200, body: { ok: true } };
  }

  /** Limpieza perezosa: borra las subidas sin publicar de más de 24 h. Un fallo de una no frena a las demás. */
  async cleanupAbandoned(orgId: string): Promise<number> {
    const now = this.now();
    let removed = 0;
    try {
      const candidates = await this.d.db.listAbandonedCandidates(orgId, new Date(now.getTime() - ABANDONED_UPLOAD_MS), CLEANUP_BATCH);
      for (const c of candidates) {
        if (!isAbandonedUpload({ createdAt: c.createdAt, postId: c.postId, postStatus: c.postStatus, deletedAt: c.deletedAt }, now)) continue;
        if (await this.dropMedia(orgId, c)) {
          removed++;
          if (c.postId) await this.d.db.deleteDraftPost(orgId, c.postId); // el borrador sin imagen no sirve
        } else this.report("cleanup", new Error(`no se pudo borrar ${c.id}`));
      }
    } catch (e) {
      this.report("cleanup", e);
    }
    return removed;
  }

  async usage(orgId: string): Promise<Result<Record<string, unknown>>> {
    await this.cleanupAbandoned(orgId);
    const [u, retained] = await Promise.all([this.d.quota.getUsage(orgId), this.d.db.retainedBytes(orgId)]);
    return { status: 200, body: { used: u.used, max: u.max, percent: u.percent, retained } };
  }
}
