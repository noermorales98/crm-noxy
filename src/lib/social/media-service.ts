import type { StorageProvider } from "./storage/types";
// @ts-expect-error Node runner requires an explicit extension.
import { readImageSize, type SocialNetwork } from "./rules/image.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { isEnabled } from "./networks.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { checkFormat, formatKindOf, validateFormat, type FormatFile, type PostKind } from "./rules/format.ts";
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
  /** Fase 2: duración del video en segundos; vacío en imágenes. */
  durationSec?: number | null;
};
export type AbandonedCandidate = { id: string; r2Key: string; createdAt: Date; postId: string | null; postStatus: string | null; deletedAt: Date | null };

export interface MediaDb {
  findClient(orgId: string, clientId: string): Promise<{ id: string } | null>;
  findAccounts(orgId: string, clientId: string, ids: string[]): Promise<{ id: string; network: SocialNetwork }[]>;
  findMedia(orgId: string, mediaId: string): Promise<MediaRecord | null>;
  confirmMedia(mediaId: string, data: { bytes: number; width: number | null; height: number | null; at: Date; durationSec?: number | null }): Promise<void>;
  listAbandonedCandidates(orgId: string, cutoff: Date, take: number): Promise<AbandonedCandidate[]>;
  retainedBytes(orgId: string): Promise<number>;
  deleteDraftPost(orgId: string, postId: string): Promise<void>;
}
export interface MediaQuota {
  reserve(i: { orgId: string; contentClientId: string; r2Key: string; url: string; contentType: string; bytes: number; kind?: "IMAGE" | "VIDEO" }): Promise<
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
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "video/mp4": "mp4", "video/quicktime": "mov" };
const HEADER_BYTES = 4096; // alcanza la caja `ftyp` de un MP4/MOV
export type { PostKind };
export type PrecheckFile = { contentType: string; bytes: number; width?: number; height?: number; durationSec?: number };

const isVideoType = (t: string) => t.toLowerCase().startsWith("video/");
/** Un MP4 o MOV empieza con una caja `ftyp` (bytes 4 a 8). Es la comprobación del tipo real, sin analizar todo el archivo. */
const hasMp4Header = (b: Uint8Array) => b.length >= 8 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70;
const formatKind = formatKindOf;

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

  /** Una red no encendida se rechaza antes de validar formato (no se castea una red ajena a las reglas de Meta). */
  private unavailable(networks: string[]): Result<Record<string, unknown>> | null {
    return networks.every((n) => isEnabled(n)) ? null : fail422("network", "Red no disponible: quita esa cuenta para continuar.");
  }

  /**
   * Revisa los archivos elegidos ANTES de subir nada: devuelve el primero que no sirve y en qué posición está.
   * Las medidas del video las manda el navegador; el peso y el tipo reales se verifican al confirmar.
   */
  async precheck(i: { orgId: string; clientId: string; postKind?: PostKind; accountIds: string[]; files: PrecheckFile[] }): Promise<Result<Record<string, unknown>>> {
    if (!(await this.d.db.findClient(i.orgId, i.clientId))) return notFound();
    if (i.accountIds.length === 0) return fail422("accounts", "Elige al menos una cuenta destino.");
    const networks = await this.networksOf(i.orgId, i.clientId, i.accountIds);
    if (!networks) return notFound();
    const off = this.unavailable(networks);
    if (off) return off;
    const kind = formatKind(i.postKind, i.files.length);
    const files: FormatFile[] = i.files.map((f) => ({ ...f, contentType: f.contentType.toLowerCase() }));
    const v = validateFormat(kind, files, networks);
    for (const n of networks) {
      const c = v.byNetwork[n];
      if (c && !c.ok) return { status: 422, body: { code: c.code, message: c.message, fileIndex: c.fileIndex ?? null, network: n } };
    }
    return { status: 200, body: { ok: true, count: i.files.length } };
  }

  async presign(i: { orgId: string; clientId: string; contentType: string; bytes: number; accountIds: string[]; postKind?: PostKind; width?: number; height?: number; durationSec?: number }): Promise<Result<Record<string, unknown>>> {
    if (!(await this.d.db.findClient(i.orgId, i.clientId))) return notFound();
    if (i.accountIds.length === 0) return fail422("accounts", "Elige al menos una cuenta destino.");
    const networks = await this.networksOf(i.orgId, i.clientId, i.accountIds);
    if (!networks) return notFound();
    const off = this.unavailable(networks);
    if (off) return off;
    const type = i.contentType.toLowerCase();
    const video = isVideoType(type);
    // Una imagen aún no se puede medir: dimensiones neutras (1080×1080) para que solo falle por formato o peso.
    const file: FormatFile = video ? { contentType: type, bytes: i.bytes, width: i.width, height: i.height, durationSec: i.durationSec } : { contentType: type, bytes: i.bytes, width: 1080, height: 1080 };
    // Un carrusel se revisa completo en `precheck`; aquí cada imagen se valida como una sola.
    const kind = formatKind(i.postKind, 1);
    for (const n of networks) {
      const c = checkFormat(kind, [file], n);
      if (!c.ok) return fail422(c.code, c.message);
    }

    await this.cleanupAbandoned(i.orgId); // libera lo abandonado antes de decidir si cabe

    const key = `social/${i.orgId}/${i.clientId}/${(this.d.newId ?? (() => crypto.randomUUID()))()}.${EXT[i.contentType.toLowerCase()] ?? "bin"}`;
    const reserved = await this.d.quota.reserve({
      orgId: i.orgId,
      contentClientId: i.clientId,
      r2Key: key,
      url: `${this.d.publicBaseUrl.replace(/\/$/, "")}/${key}`,
      contentType: type,
      bytes: i.bytes,
      kind: video ? "VIDEO" : "IMAGE",
    });
    if (!reserved.ok) return { status: 409, body: { code: "quota", free: reserved.free, retainedBy: reserved.retainedBy } };
    try {
      const signed = await this.d.storage.presignPut(key, type, i.bytes, PRESIGN_TTL_SECONDS);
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

  async confirm(i: { orgId: string; mediaId: string; accountIds?: string[]; postKind?: PostKind; width?: number; height?: number; durationSec?: number }): Promise<Result<Record<string, unknown>>> {
    const m = await this.d.db.findMedia(i.orgId, i.mediaId);
    if (!m || m.deletedAt) return notFound();
    // Sin cuentas destino no hay contra qué validar (AC7): se exige siempre.
    if (!i.accountIds || i.accountIds.length === 0) return fail422("accounts", "Elige al menos una cuenta destino.");
    const networks = await this.networksOf(i.orgId, m.contentClientId, i.accountIds);
    if (!networks) return notFound();
    const off = this.unavailable(networks);
    if (off) return off;
    const type = m.contentType.toLowerCase();
    const video = isVideoType(type);
    const kind = formatKind(i.postKind, 1);
    const verify = async (f: FormatFile) => {
      for (const n of networks) {
        const c = checkFormat(kind, [f], n);
        if (!c.ok) {
          await this.dropMedia(i.orgId, m);
          return fail422(c.code, c.message);
        }
      }
      return null;
    };
    const answer = (w: number | null, h: number | null, bytes: number, durationSec: number | null) => ({ status: 200, body: video ? { width: w, height: h, bytes, durationSec } : { width: w, height: h, bytes } });

    if (m.confirmedAt && (video || (m.width && m.height))) {
      const again = await verify({ contentType: type, bytes: m.bytes, width: m.width ?? undefined, height: m.height ?? undefined, durationSec: m.durationSec ?? undefined });
      return again ?? answer(m.width, m.height, m.bytes, m.durationSec ?? null);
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
    const bytes = await this.d.storage.getRange(m.r2Key, 0, Math.min(head.bytes, video ? HEADER_BYTES : HEAD_BYTES) - 1);

    if (video) {
      if (!hasMp4Header(bytes)) {
        await this.dropMedia(i.orgId, m);
        return fail422("format", "El contenido del archivo no es un video MP4 o MOV. Expórtalo de nuevo como MP4.");
      }
      const dims = { width: i.width, height: i.height, durationSec: i.durationSec };
      const bad = await verify({ contentType: type, bytes: head.bytes, ...dims });
      if (bad) return bad;
      const seconds = typeof i.durationSec === "number" ? Math.round(i.durationSec) : null; // la columna es entera; la regla ya se aplicó al valor real
      await this.d.db.confirmMedia(m.id, { bytes: head.bytes, width: i.width ?? null, height: i.height ?? null, durationSec: seconds, at: this.now() });
      return answer(i.width ?? null, i.height ?? null, head.bytes, seconds);
    }

    const size = readImageSize(bytes);
    if (!size) {
      await this.dropMedia(i.orgId, m);
      return fail422("unreadable", "No se pudo leer la imagen. Prueba con otro archivo JPEG o PNG.");
    }
    if (`image/${size.type}` !== type) {
      await this.dropMedia(i.orgId, m);
      return fail422("format", "El contenido del archivo no coincide con su formato. Expórtalo de nuevo como JPEG o PNG.");
    }
    const bad = await verify({ contentType: type, bytes: head.bytes, width: size.width, height: size.height });
    if (bad) return bad;
    await this.d.db.confirmMedia(m.id, { bytes: head.bytes, width: size.width, height: size.height, at: this.now() });
    return answer(size.width, size.height, head.bytes, null);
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
