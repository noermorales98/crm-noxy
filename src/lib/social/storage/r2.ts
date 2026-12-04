// @ts-expect-error Node runner requires an explicit extension.
import { awsEncode, canonicalQuery, presignUrl, signHeaders, type SigCreds } from "./sigv4.ts";
import type { StorageProvider } from "./types.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { SocialConfigError, configMissing } from "../config-error.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { assertKey, assertPrefix, assertPresign, assertRange } from "./keys.ts";

export type R2Config = { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string };
type Fetch = typeof fetch;

/** Almacenamiento en Cloudflare R2 (API compatible con S3, estilo ruta, región «auto»). Sin SDK. */
export class R2Storage implements StorageProvider {
  private readonly host: string;
  private readonly creds: SigCreds;
  private readonly cfg: R2Config;
  private readonly doFetch: Fetch;
  private readonly clock: () => Date;
  constructor(cfg: R2Config, doFetch: Fetch = fetch, clock: () => Date = () => new Date()) {
    this.cfg = cfg;
    this.doFetch = doFetch;
    this.clock = clock;
    const missing = configMissing({ R2_ACCOUNT_ID: cfg.accountId, R2_ACCESS_KEY_ID: cfg.accessKeyId, R2_SECRET_ACCESS_KEY: cfg.secretAccessKey, R2_BUCKET: cfg.bucket }, ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"]);
    if (missing.length) throw new SocialConfigError(missing);
    this.host = `${cfg.accountId}.r2.cloudflarestorage.com`;
    this.creds = { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey, region: "auto" };
  }

  private path(key: string): string {
    return `/${awsEncode(this.cfg.bucket)}/${awsEncode(key, true)}`;
  }

  async presignPut(key: string, contentType: string, bytes: number, ttlSeconds: number): Promise<{ url: string; headers: Record<string, string> }> {
    assertKey(key);
    assertPresign(bytes, ttlSeconds);
    // content-length va firmado: R2 rechaza una subida de otro tamaño. El navegador lo pone solo, por eso no se devuelve en `headers`.
    const url = presignUrl({
      method: "PUT",
      host: this.host,
      path: this.path(key),
      creds: this.creds,
      now: this.clock(),
      expiresSeconds: ttlSeconds,
      headers: { "content-length": String(bytes), "content-type": contentType },
    });
    return { url, headers: { "content-type": contentType } };
  }

  private async call(method: string, path: string, query: Record<string, string> = {}, extra: Record<string, string> = {}) {
    const headers = signHeaders({ method, host: this.host, path, query, creds: this.creds, now: this.clock(), headers: extra });
    const qs = Object.keys(query).length ? `?${canonicalQuery(query)}` : "";
    return this.doFetch(`https://${this.host}${path}${qs}`, { method, headers });
  }

  async head(key: string) {
    assertKey(key);
    const res = await this.call("HEAD", this.path(key));
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`R2 HEAD falló (${res.status})`);
    return { bytes: Number(res.headers.get("content-length") ?? 0), contentType: res.headers.get("content-type") ?? "" };
  }

  async getRange(key: string, from: number, to: number): Promise<Buffer> {
    assertKey(key);
    assertRange(from, to);
    const res = await this.call("GET", this.path(key), {}, { range: `bytes=${from}-${to}` });
    if (res.status !== 206) throw new Error(`R2 GET de rango falló: se esperaba 206 y llegó ${res.status}`);
    return Buffer.from(await res.arrayBuffer());
  }

  async delete(key: string): Promise<void> {
    assertKey(key);
    const res = await this.call("DELETE", this.path(key));
    if (res.status === 404 || res.ok) return;
    throw new Error(`R2 DELETE falló (${res.status})`);
  }

  async list(prefix: string) {
    assertPrefix(prefix);
    const out: { key: string; bytes: number; lastModified: Date | null }[] = [];
    let token: string | undefined;
    do {
      const query: Record<string, string> = { "list-type": "2", prefix };
      if (token) query["continuation-token"] = token;
      const res = await this.call("GET", `/${awsEncode(this.cfg.bucket)}`, query);
      if (!res.ok) throw new Error(`R2 LIST falló (${res.status})`);
      const xml = await res.text();
      for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
        const key = /<Key>([\s\S]*?)<\/Key>/.exec(m[1])?.[1];
        const size = /<Size>(\d+)<\/Size>/.exec(m[1])?.[1];
        if (key === undefined) continue;
        if (size === undefined) throw new Error("R2 LIST: un objeto llegó sin tamaño.");
        const stamp = /<LastModified>([\s\S]*?)<\/LastModified>/.exec(m[1])?.[1];
        const when = stamp ? new Date(stamp) : null;
        out.push({ key: decodeXml(key), bytes: Number(size), lastModified: when && Number.isFinite(when.getTime()) ? when : null });
      }
      if (/<IsTruncated>true<\/IsTruncated>/.test(xml)) {
        token = /<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/.exec(xml)?.[1];
        if (!token) throw new Error("R2 LIST: respuesta truncada sin token de continuación.");
      } else {
        token = undefined;
      }
    } while (token);
    return out;
  }
}

function decodeXml(s: string): string {
  return s
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, h: string) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_m, d: string) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}

/** Proveedor configurado por variables de entorno; lanza un error claro si falta alguna. */
export function r2FromEnv(): R2Storage {
  return new R2Storage({
    accountId: process.env.R2_ACCOUNT_ID ?? "",
    accessKeyId: process.env.R2_ACCESS_KEY_ID ?? "",
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY ?? "",
    bucket: process.env.R2_BUCKET ?? "",
  });
}
