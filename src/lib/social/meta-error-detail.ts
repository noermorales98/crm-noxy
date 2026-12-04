// Detalle saneado de un error de la Graph API de Meta (diagnóstico). Puro: sin red ni base de datos.
// Solo se conservan campos conocidos, con tope de longitud y sin credenciales; nunca la respuesta cruda.

export type MetaErrorDetail = {
  httpStatus?: number;
  code?: number;
  subcode?: number;
  type?: string;
  message?: string;
  userTitle?: string;
  userMsg?: string;
  traceId?: string;
  transient?: boolean;
};

const MAX = { type: 60, message: 300, userTitle: 120, userMsg: 300 } as const;
const MAX_SERIALIZED = 1500;
const MIN_SECRET = 6;
const TRACE = /^[A-Za-z0-9_+/=-]{4,64}$/;

/** Quita de un texto todo lo que pueda ser una credencial: pares clave=valor, Bearer, tokens de Meta, textos opacos largos, parámetros de URL y los secretos conocidos. */
export function redact(text: string, secrets: string[] = []): string {
  let s = text;
  for (const secret of secrets) if (secret.length >= MIN_SECRET) s = s.split(secret).join("[quitado]");
  return s
    .replace(/(https?:\/\/[^\s?#"'<>]+)[?#][^\s"'<>]*/gi, "$1?[quitado]")
    .replace(/\b(access_token|client_secret|app_secret|secret|token|api[-_]?key|authorization|signature)=[^\s&"']+/gi, "$1=[quitado]")
    .replace(/Bearer\s+\S+/gi, "Bearer [quitado]")
    .replace(/\bEA[A-Za-z0-9]{12,}/g, "[quitado]")
    .replace(/\b[A-Za-z0-9_-]{40,}\b/g, "[quitado]");
}

const CONTROL = /[\u0000-\u001f\u007f]+/g;
function text(v: unknown, max: number, secrets: string[]): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = redact(v.replace(CONTROL, " "), secrets).replace(/\s+/g, " ").trim().slice(0, max);
  return t.length > 0 ? t : undefined;
}
const int = (v: unknown): number | undefined => (typeof v === "number" && Number.isInteger(v) && Number.isFinite(v) ? v : undefined);

/** Reduce cualquier objeto a los campos permitidos, ya saneados. */
function normalize(o: Record<string, unknown>, secrets: string[]): MetaErrorDetail {
  const d: MetaErrorDetail = {};
  const httpStatus = int(o.httpStatus);
  if (httpStatus !== undefined && httpStatus > 0) d.httpStatus = httpStatus;
  const code = int(o.code);
  if (code !== undefined) d.code = code;
  const subcode = int(o.subcode);
  if (subcode !== undefined) d.subcode = subcode;
  const type = text(o.type, MAX.type, secrets);
  if (type) d.type = type;
  const message = text(o.message, MAX.message, secrets);
  if (message) d.message = message;
  const userTitle = text(o.userTitle, MAX.userTitle, secrets);
  if (userTitle) d.userTitle = userTitle;
  const userMsg = text(o.userMsg, MAX.userMsg, secrets);
  if (userMsg) d.userMsg = userMsg;
  if (typeof o.traceId === "string" && TRACE.test(o.traceId)) d.traceId = o.traceId;
  if (typeof o.transient === "boolean") d.transient = o.transient;
  return d;
}

/** Detalle de una respuesta de error de Graph. `null` si no hay nada que guardar (p. ej. no hubo respuesta). */
export function detailFromGraph(status: number, json: unknown, secrets: string[] = []): MetaErrorDetail | null {
  const e = (json as { error?: unknown } | null)?.error;
  const err = e && typeof e === "object" ? (e as Record<string, unknown>) : {};
  const d = normalize(
    { httpStatus: status, code: err.code, subcode: err.error_subcode, type: err.type, message: err.message, userTitle: err.error_user_title, userMsg: err.error_user_msg, traceId: err.fbtrace_id, transient: err.is_transient },
    secrets,
  );
  return Object.keys(d).length > 0 ? d : null;
}

/** Texto JSON para guardar (con tope de tamaño) o `null`. */
export function serializeDetail(d: MetaErrorDetail | null | undefined, secrets: string[] = []): string | null {
  if (!d) return null;
  let n = normalize(d as Record<string, unknown>, secrets);
  if (Object.keys(n).length === 0) return null;
  let raw = JSON.stringify(n);
  if (raw.length > MAX_SERIALIZED) {
    n = { ...n, message: undefined, userMsg: undefined };
    raw = JSON.stringify(n);
  }
  return raw.length > MAX_SERIALIZED ? null : raw;
}

/** Lee lo guardado: solo devuelve campos conocidos y saneados; cualquier otra cosa da `null`. */
export function parseDetail(raw: string | null | undefined): MetaErrorDetail | null {
  if (!raw) return null;
  try {
    const v: unknown = JSON.parse(raw);
    if (!v || typeof v !== "object" || Array.isArray(v)) return null;
    const d = normalize(v as Record<string, unknown>, []);
    return Object.keys(d).length > 0 ? d : null;
  } catch {
    return null;
  }
}

export type DetailSummary = { cause: "none" | "meta_message" | "meta_code" | "transient" | "indeterminate"; headline: string };

/** Resumen para la persona. Solo afirma lo que Meta dijo: sin código ni mensaje no atribuye la causa a nada. */
export function summarizeDetail(d: MetaErrorDetail | null): DetailSummary {
  if (!d) return { cause: "none", headline: "" };
  const codeText = d.code !== undefined ? `código ${d.code}${d.subcode !== undefined ? `, subcódigo ${d.subcode}` : ""}` : d.httpStatus !== undefined ? `HTTP ${d.httpStatus}` : "sin código";
  if (d.transient === true) return { cause: "transient", headline: `Meta indicó un fallo pasajero (${codeText}).` };
  if (d.userMsg || d.userTitle) return { cause: "meta_message", headline: `Meta dice: ${[d.userTitle, d.userMsg].filter(Boolean).join(" — ")}` };
  if (d.code !== undefined && (d.subcode !== undefined || d.message)) {
    return { cause: "meta_code", headline: `Meta rechazó la publicación (${codeText})${d.message ? `: ${d.message}` : ""}` };
  }
  return { cause: "indeterminate", headline: `Meta rechazó la publicación (${codeText}) sin explicar el motivo. La causa es indeterminada.` };
}

/** Para las respuestas del API: el destino sin el texto guardado y con el detalle ya validado (`null` si no hay o no es válido). */
export function exposeTargetDetail<T extends { errorDetail?: string | null }>(t: T): Omit<T, "errorDetail"> & { errorDetail: MetaErrorDetail | null } {
  const { errorDetail, ...rest } = t;
  return { ...rest, errorDetail: parseDetail(errorDetail) };
}
