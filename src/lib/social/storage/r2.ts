// @ts-expect-error Node runner requires an explicit extension.
import { awsEncode, presignUrl, signHeaders, type SigCreds } from "./sigv4.ts";
import type { StorageProvider } from "./types.ts";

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
    if (!cfg.accountId || !cfg.accessKeyId || !cfg.secretAccessKey || !cfg.bucket) {
      throw new Error("Falta configurar R2 (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET).");
    }
    this.host = `${cfg.accountId}.r2.cloudflarestorage.com`;
    this.creds = { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey, region: "auto" };
  }

  private path(key: string): string {
    return `/${awsEncode(this.cfg.bucket)}/${awsEncode(key, true)}`;
  }

  async presignPut(key: string, contentType: string, _bytes: number, ttlSeconds: number) {
    const url = presignUrl({
      method: "PUT",
      host: this.host,
      path: this.path(key),
      creds: this.creds,
      now: this.clock(),
      expiresSeconds: ttlSeconds,
      headers: { "content-type": contentType },
    });
    return { url, headers: { "content-type": contentType } };
  }

  private async call(method: string, path: string, query: Record<string, string> = {}, extra: Record<string, string> = {}) {
    const headers = signHeaders({ method, host: this.host, path, query, creds: this.creds, now: this.clock(), headers: extra });
    const qs = Object.keys(query).length ? `?${new URLSearchParams(query).toString()}` : "";
    return this.doFetch(`https://${this.host}${path}${qs}`, { method, headers });
  }

  async head(key: string) {
    const res = await this.call("HEAD", this.path(key));
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`R2 HEAD falló (${res.status})`);
    return { bytes: Number(res.headers.get("content-length") ?? 0), contentType: res.headers.get("content-type") ?? "" };
  }

  async getRange(key: string, from: number, to: number): Promise<Buffer> {
    const res = await this.call("GET", this.path(key), {}, { range: `bytes=${from}-${to}` });
    if (!res.ok) throw new Error(`R2 GET falló (${res.status})`);
    return Buffer.from(await res.arrayBuffer());
  }

  async delete(key: string): Promise<void> {
    const res = await this.call("DELETE", this.path(key));
    if (res.status === 404 || res.ok) return;
    throw new Error(`R2 DELETE falló (${res.status})`);
  }

  async list(prefix: string) {
    const out: { key: string; bytes: number }[] = [];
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
        if (key !== undefined) out.push({ key: decodeXml(key), bytes: Number(size ?? 0) });
      }
      token = /<IsTruncated>true<\/IsTruncated>/.test(xml) ? /<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/.exec(xml)?.[1] : undefined;
    } while (token);
    return out;
  }
}

function decodeXml(s: string): string {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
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
