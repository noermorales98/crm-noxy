import { createHash, createHmac } from "node:crypto";

// Firma AWS SigV4 mínima (sin SDK) para R2/S3: URL prefirmada y cabeceras de autorización.
export type SigCreds = { accessKeyId: string; secretAccessKey: string; region: string; service?: string };

const sha256Hex = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");
const hmac = (key: Buffer | string, data: string) => createHmac("sha256", key).update(data).digest();

/** Codificación de URI de AWS: todo salvo A-Z a-z 0-9 - _ . ~ (y «/» si se pide mantenerlo). */
export function awsEncode(s: string, keepSlash = false): string {
  return [...Buffer.from(s, "utf8")]
    .map((b) => {
      const c = String.fromCharCode(b);
      return /[A-Za-z0-9\-_.~]/.test(c) || (keepSlash && c === "/") ? c : `%${b.toString(16).toUpperCase().padStart(2, "0")}`;
    })
    .join("");
}

export function amzDate(now: Date): { date: string; stamp: string } {
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  return { stamp, date: stamp.slice(0, 8) };
}

function signingKey(c: SigCreds, date: string): Buffer {
  const k1 = hmac(`AWS4${c.secretAccessKey}`, date);
  const k2 = hmac(k1, c.region);
  const k3 = hmac(k2, c.service ?? "s3");
  return hmac(k3, "aws4_request");
}

export function canonicalQuery(q: Record<string, string>): string {
  return Object.keys(q)
    .sort()
    .map((k) => `${awsEncode(k)}=${awsEncode(q[k])}`)
    .join("&");
}

/** URL prefirmada (firma en la query). `signedHeaders` debe incluir al menos `host`. */
export function presignUrl(o: {
  method: string;
  host: string;
  path: string; // ya codificado, empieza por «/»
  creds: SigCreds;
  now: Date;
  expiresSeconds: number;
  headers?: Record<string, string>; // cabeceras firmadas además de host (minúsculas)
  protocol?: string;
}): string {
  const { date, stamp } = amzDate(o.now);
  const service = o.creds.service ?? "s3";
  const scope = `${date}/${o.creds.region}/${service}/aws4_request`;
  const headers: Record<string, string> = { host: o.host, ...(o.headers ?? {}) };
  const names = Object.keys(headers).sort();
  const query: Record<string, string> = {
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${o.creds.accessKeyId}/${scope}`,
    "X-Amz-Date": stamp,
    "X-Amz-Expires": String(o.expiresSeconds),
    "X-Amz-SignedHeaders": names.join(";"),
  };
  const canonical = [
    o.method,
    o.path,
    canonicalQuery(query),
    names.map((n) => `${n}:${headers[n].trim()}\n`).join(""),
    names.join(";"),
    "UNSIGNED-PAYLOAD",
  ].join("\n");
  const toSign = ["AWS4-HMAC-SHA256", stamp, scope, sha256Hex(canonical)].join("\n");
  const signature = createHmac("sha256", signingKey(o.creds, date)).update(toSign).digest("hex");
  return `${o.protocol ?? "https"}://${o.host}${o.path}?${canonicalQuery(query)}&X-Amz-Signature=${signature}`;
}

/** Cabeceras para una petición firmada con `Authorization` (HEAD, GET, DELETE, listado). */
export function signHeaders(o: {
  method: string;
  host: string;
  path: string; // codificado
  query?: Record<string, string>;
  creds: SigCreds;
  now: Date;
  headers?: Record<string, string>;
}): Record<string, string> {
  const { date, stamp } = amzDate(o.now);
  const service = o.creds.service ?? "s3";
  const scope = `${date}/${o.creds.region}/${service}/aws4_request`;
  const payloadHash = sha256Hex("");
  const headers: Record<string, string> = { host: o.host, "x-amz-content-sha256": payloadHash, "x-amz-date": stamp, ...(o.headers ?? {}) };
  const names = Object.keys(headers).sort();
  const canonical = [
    o.method,
    o.path,
    canonicalQuery(o.query ?? {}),
    names.map((n) => `${n}:${headers[n].trim()}\n`).join(""),
    names.join(";"),
    payloadHash,
  ].join("\n");
  const toSign = ["AWS4-HMAC-SHA256", stamp, scope, sha256Hex(canonical)].join("\n");
  const signature = createHmac("sha256", signingKey(o.creds, date)).update(toSign).digest("hex");
  const { host: _host, ...rest } = headers;
  void _host;
  return { ...rest, Authorization: `AWS4-HMAC-SHA256 Credential=${o.creds.accessKeyId}/${scope}, SignedHeaders=${names.join(";")}, Signature=${signature}` };
}
