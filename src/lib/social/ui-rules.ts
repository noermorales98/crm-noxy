// Reglas puras de la pantalla Social Hub (T019): sin React ni red, para probarlas sin navegador.
// @ts-expect-error Node runner requires an explicit extension.
import { summarizeDetail, type MetaErrorDetail } from "./meta-error-detail.ts";
// @ts-expect-error Node runner requires an explicit extension.
import { isEnabled, type EnabledNetwork } from "./networks.ts";
export type Network = EnabledNetwork;
export const NETWORK_LABEL: Record<string, string> = { INSTAGRAM: "Instagram", FACEBOOK: "Facebook" };

/** Tipos de publicación de Meta en palabras de todos los días, con una frase que explica qué son. */
export const MEDIA_TYPE: Record<string, { label: string; hint: string }> = {
  REEL: { label: "Reel", hint: "Video vertical corto" },
  VIDEO: { label: "Video", hint: "Video publicado en el muro" },
  CAROUSEL_ALBUM: { label: "Carrusel", hint: "Varias fotos o videos que se deslizan en una sola publicación" },
  ALBUM: { label: "Álbum de fotos", hint: "Varias fotos juntas en una sola publicación" },
  PHOTO: { label: "Foto", hint: "Una sola imagen" },
  IMAGE: { label: "Foto", hint: "Una sola imagen" },
  STORY: { label: "Historia", hint: "Publicación que desaparece a las 24 horas" },
  LINK: { label: "Enlace", hint: "Publicación que comparte un enlace" },
  STATUS: { label: "Solo texto", hint: "Publicación sin foto ni video" },
};
/** Nombre legible de un tipo de Meta; si es desconocido, lo pasa a minúsculas sin guiones bajos. */
export function mediaTypeLabel(type: string): string {
  const t = (type ?? "").toUpperCase();
  if (MEDIA_TYPE[t]) return MEDIA_TYPE[t].label;
  const plain = t.replace(/_/g, " ").toLowerCase();
  return plain ? plain[0].toUpperCase() + plain.slice(1) : "Otro";
}
const LIMIT: Record<string, number> = { INSTAGRAM: 2200, FACEBOOK: 63206 };
/** Cancún no tiene horario de verano: siempre UTC−5. */
const CANCUN_OFFSET_H = 5;
const MAX_SCHEDULE_MS = 60 * 86400_000;

export const canDisconnect = (role: string | null | undefined): boolean => role === "OWNER" || role === "ADMIN";

/** Límite de caracteres que aplica a un texto compartido: el de la red más estricta elegida. */
export function captionLimit(networks: string[]): number {
  if (networks.length === 0) return 0;
  return Math.min(...networks.map(limitOf));
}
/** Límite de una red; una red no encendida no hereda el de Meta: 0. */
export const limitOf = (network: string): number => (isEnabled(network) ? LIMIT[network] : 0);

/** Qué se puede hacer con una cuenta en pantalla. Una red no encendida se ve (y se puede desconectar) pero no se usa. */
export function accountNote(a: { network: string; status: string }): { label: string | null; canReconnect: boolean; canOpenProfile: boolean; canPick: boolean } {
  if (!isEnabled(a.network)) return { label: "Red no disponible", canReconnect: false, canOpenProfile: false, canPick: false };
  const ok = a.status === "CONNECTED";
  return { label: null, canReconnect: !ok, canOpenProfile: true, canPick: ok };
}
/** Cuentas que se pueden elegir al publicar: red encendida y conectada. */
export const pickableAccounts = <T extends { network: string; status: string }>(accounts: T[]): T[] => accounts.filter((a) => accountNote(a).canPick);

/** «YYYY-MM-DD» + «HH:mm» en hora de Cancún → instante; `null` si falta algo o no es una fecha real. */
export function scheduleFrom(date: string, time: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const d = new Date(`${date}T${time}:00-0${CANCUN_OFFSET_H}:00`);
  if (Number.isNaN(d.getTime())) return null;
  // new Date acepta algunos días inexistentes (31 de febrero → marzo): se comprueba el viaje de ida y vuelta.
  const back = new Date(d.getTime() - CANCUN_OFFSET_H * 3600_000).toISOString();
  return back.startsWith(`${date}T${time}`) ? d : null;
}

export function scheduleError(at: Date, now: Date): string | null {
  if (at.getTime() <= now.getTime()) return "Elige una fecha y hora futuras.";
  if (at.getTime() > now.getTime() + MAX_SCHEDULE_MS) return "Solo se puede programar hasta con 60 días de anticipación.";
  return null;
}

/** Texto que se publicará en una red: el propio si lo escribieron, si no el base. */
export function textFor(mode: "same" | "diff", base: string, texts: Record<string, string>, accountId: string): string {
  if (mode === "same") return base;
  const own = texts[accountId];
  return own && own.trim() ? own : base;
}

/** Tipos que se ofrecen en la ventana de publicación (un video normal se publica como Reel). */
export type UiKind = "POST" | "REEL" | "STORY";
export const KIND_LABEL: Record<UiKind, string> = { POST: "Publicación", REEL: "Reel", STORY: "Historia" };
export const MAX_FILES = 10;
/** Solo una publicación lleva varias imágenes (carrusel). */
export const allowsMany = (kind: UiKind): boolean => kind === "POST";
/** Clases de archivo que acepta el selector de cada tipo. */
export function acceptFor(kind: UiKind): string {
  if (kind === "POST") return "image/jpeg,image/png";
  if (kind === "REEL") return "video/mp4,video/quicktime";
  return "image/jpeg,image/png,video/mp4,video/quicktime";
}
const MEDIA_PROMPT: Record<UiKind, string> = { POST: "Elige una imagen.", REEL: "Elige un video.", STORY: "Elige una imagen o un video." };
/** Reorden sin mutar: mueve el elemento `from` una posición (`delta` = -1 o 1); fuera de los bordes no hace nada. */
export function moveItem<T>(list: T[], from: number, delta: number): T[] {
  const to = from + delta;
  if (from < 0 || from >= list.length || to < 0 || to >= list.length) return list.slice();
  const out = list.slice();
  [out[from], out[to]] = [out[to], out[from]];
  return out;
}
/** Motivo por el que la cantidad de archivos no sirve para ese tipo, o `null`. */
export function filesBlock(kind: UiKind, count: number): string | null {
  if (allowsMany(kind)) return count > MAX_FILES ? `Un carrusel lleva hasta ${MAX_FILES} imágenes.` : null;
  return count > 1 ? `${KIND_LABEL[kind]} lleva un solo archivo.` : null;
}

export type ComposerInput = {
  /** Hay al menos un archivo elegido y válido (en la fase 1 era «una imagen»; el nombre se conserva). */
  hasImage: boolean;
  kind?: UiKind;
  accountIds: string[];
  networks: string[];
  mode: "same" | "diff";
  text: string;
  texts: Record<string, string>;
  when: "now" | "later";
  scheduledAt: Date | null;
  now: Date;
  busy: boolean;
};

/** Motivo por el que todavía no se puede publicar o programar, o `null` si ya se puede. */
export function composerBlock(i: ComposerInput): string | null {
  if (i.busy) return "Publicando…";
  if (!i.hasImage) return MEDIA_PROMPT[i.kind ?? "POST"];
  if (i.accountIds.length === 0) return "Elige al menos una cuenta.";
  if (i.networks.some((n) => !isEnabled(n))) return "Red no disponible: quita esa cuenta.";
  if (i.mode === "same") {
    if (!i.text.trim()) return "Escribe el texto.";
    const lim = captionLimit(i.networks);
    if (i.text.length > lim) return `El texto supera el límite de ${lim.toLocaleString("es")} caracteres.`;
  } else {
    for (let n = 0; n < i.accountIds.length; n++) {
      const t = (i.texts[i.accountIds[n]] ?? "").trim() ? i.texts[i.accountIds[n]] : "";
      const net = i.networks[n];
      if (!t.trim()) return `Falta el texto de ${NETWORK_LABEL[net] ?? "una red"}.`;
      if (t.length > limitOf(net)) return `El texto de ${NETWORK_LABEL[net] ?? "una red"} supera el límite de ${limitOf(net).toLocaleString("es")} caracteres.`;
    }
  }
  if (i.when === "later") {
    if (!i.scheduledAt) return "Elige la fecha y la hora.";
    return scheduleError(i.scheduledAt, i.now);
  }
  return null;
}

export type Tone = "ok" | "warn" | "err" | "info" | "idle";
export function postBadge(status: string): { tone: Tone; label: string } {
  switch (status) {
    case "PUBLISHED": return { tone: "ok", label: "Publicada" };
    case "PARTIAL": return { tone: "warn", label: "Parcial" };
    case "FAILED": return { tone: "err", label: "Falló" };
    case "SCHEDULED": return { tone: "info", label: "Programada" };
    case "PUBLISHING": return { tone: "info", label: "Publicando" };
    case "PROCESSING": return { tone: "info", label: "Procesando" };
    default: return { tone: "idle", label: "Borrador" };
  }
}

export function usageTone(percent: number): "ok" | "warn" | "high" | "danger" {
  if (percent >= 95) return "danger";
  if (percent >= 85) return "high";
  if (percent >= 70) return "warn";
  return "ok";
}

/** Mes completo [from, to) en hora de Cancún, como ISO, para pedir al servidor las publicaciones de ese mes. */
export function calendarWindow(year: number, month: number): { from: string; to: string } {
  const start = Date.UTC(year, month, 1, CANCUN_OFFSET_H);
  const end = Date.UTC(year, month + 1, 1, CANCUN_OFFSET_H);
  return { from: new Date(start).toISOString(), to: new Date(end).toISOString() };
}

export type GridCell = { key: string; day: number; inMonth: boolean };
/** Semanas completas (lunes a domingo) del mes, con los días de relleno de los meses vecinos. */
export function monthGrid(year: number, month: number): GridCell[] {
  const first = new Date(Date.UTC(year, month, 1));
  const lead = (first.getUTCDay() + 6) % 7; // lunes = 0
  const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const total = Math.ceil((lead + days) / 7) * 7;
  const out: GridCell[] = [];
  for (let n = 0; n < total; n++) {
    const d = new Date(Date.UTC(year, month, 1 - lead + n));
    out.push({ key: d.toISOString().slice(0, 10), day: d.getUTCDate(), inMonth: d.getUTCMonth() === month });
  }
  return out;
}

/** Día (YYYY-MM-DD, hora de Cancún) al que pertenece un instante. */
export function cancunDay(iso: string): string {
  return new Date(new Date(iso).getTime() - CANCUN_OFFSET_H * 3600_000).toISOString().slice(0, 10);
}

type TargetLike = { status: string; outcomeUnknown?: boolean; error?: string | null; failKind?: string | null; nextCheckAt?: string | null };
/** Estado de una cuenta dentro de una publicación, en una palabra y un tono. */
export function targetState(t: TargetLike): { tone: "ok" | "warn" | "err" | "info"; label: string } {
  if (t.status === "PUBLISHED") return { tone: "ok", label: "Publicada" };
  if (t.status === "PROCESSING") return { tone: "info", label: "Procesando" };
  if (t.status === "CLAIMED") return { tone: "info", label: "Publicando" };
  if (t.status === "FAILED") {
    if (t.failKind === "RECONNECT") return { tone: "warn", label: "Reconectar" };
    if (t.outcomeUnknown) return { tone: "warn", label: "Sin confirmar" };
    if (t.failKind === "TRANSIENT" && t.nextCheckAt) return { tone: "info", label: "Reintentará" };
    return { tone: "err", label: "Falló" };
  }
  return t.error ? { tone: "warn", label: "Pendiente" } : { tone: "info", label: "Pendiente" };
}

/** «Reintentar» a mano: no mientras la red procesa, no si ya hay un reintento automático, no en una programada. */
export function canRetryTarget(t: TargetLike, postStatus: string): boolean {
  if (postStatus === "SCHEDULED") return false;
  if (t.status === "PENDING") return true;
  if (t.status !== "FAILED") return false;
  return !(t.failKind === "TRANSIENT" && t.nextCheckAt);
}

/** Cuentas cuyo acceso venció o fue revocado. */
export const reconnectNeeded = <T extends { status: string }>(accounts: T[]): T[] => accounts.filter((a) => a.status === "RECONNECT_NEEDED");

/** La pantalla se refresca sola mientras algo esté procesándose o esperando un reintento. */
export const needsPolling = (posts: { status: string }[]): boolean => posts.some((p) => p.status === "PROCESSING" || p.status === "PUBLISHING");

/** Tipo de publicación que se sugiere al publicar desde una pieza del calendario (la persona lo puede cambiar). */
export function kindForPiece(type: string): UiKind {
  if (type === "reel" || type === "video") return "REEL";
  if (type === "historia") return "STORY";
  return "POST";
}

/** Se puede borrar una publicación que no esté publicándose ni procesándose (una programada se cancela, no se borra). */
export const canDeletePost = (status: string): boolean => !["PUBLISHING", "PROCESSING", "SCHEDULED"].includes(status);

/** Redes donde la publicación quedó publicada (las únicas donde hay algo que borrar), sin repetir y en orden alfabético. */
export const networksToDelete = (targets: { status: string; account: { network: string } }[]): string[] =>
  [...new Set(targets.filter((t) => t.status === "PUBLISHED").map((t) => t.account.network))].sort();

type FailTarget = { status: string; error?: string | null; failKind?: string | null; outcomeUnknown?: boolean; nextCheckAt?: string | null; errorDetail?: MetaErrorDetail | null };
export type FailureNotice = { headline: string; hint: string | null; rows: { label: string; value: string }[] };

/** Qué mostrar de una cuenta que no publicó: resumen, qué hacer y el detalle técnico. Solo afirma lo que Meta dijo. */
export function failureNotice(t: FailTarget): FailureNotice | null {
  if (t.status !== "FAILED") return null;
  const d = t.errorDetail ?? null;
  const sum = summarizeDetail(d);
  const headline = sum.cause !== "none" ? sum.headline : (t.error ?? "");
  if (!headline) return null;
  let hint: string | null = null;
  if (t.failKind === "RECONNECT") hint = "Reconecta la cuenta para poder publicar.";
  else if (t.outcomeUnknown || t.failKind === "UNKNOWN") hint = "Revisa en la red si ya salió antes de reintentar.";
  else if (t.failKind === "TRANSIENT" && t.nextCheckAt) hint = "Se volverá a intentar sola.";
  else if (sum.cause === "meta_message") hint = "Corrige lo que indica Meta y vuelve a publicar.";
  else if (sum.cause === "indeterminate") hint = `Meta no dio más datos. Revisa que el archivo cumpla el formato y vuelve a publicar.${d?.traceId ? ` Si se repite, pasa a soporte este ID de seguimiento: ${d.traceId}.` : ""}`;
  else if (sum.cause === "meta_code") hint = "Revisa que el archivo cumpla el formato y vuelve a publicar.";
  else if (!d && /^Meta/.test(t.error ?? "")) hint = "Este error se registró antes de guardar el detalle técnico; la causa no se puede recuperar.";
  const rows: { label: string; value: string }[] = [];
  const add = (label: string, v: string | number | undefined) => { if (v !== undefined && v !== "") rows.push({ label, value: String(v) }); };
  add("Código", d?.code);
  add("Subcódigo", d?.subcode);
  add("Tipo", d?.type);
  add("Mensaje de Meta", d?.message);
  add("Título para el usuario", d?.userTitle);
  add("Mensaje para el usuario", d?.userMsg);
  add("ID de seguimiento (fbtrace_id)", d?.traceId);
  add("Estado HTTP", d?.httpStatus);
  if (d?.transient !== undefined) add("Fallo pasajero", d.transient ? "Sí" : "No");
  return { headline, hint, rows };
}

export type PickState = "free" | "here" | "elsewhere";
export type PickPageLike = { pageId: string; facebook: PickState; instagram: { state: PickState } | null };
export type PickChoice = Record<string, { facebook: boolean; instagram: boolean }>;

/** Punto de partida del selector: nada marcado salvo lo que este cliente ya tiene conectado. */
export function initialPick(pages: PickPageLike[]): PickChoice {
  const out: PickChoice = {};
  for (const p of pages) out[p.pageId] = { facebook: p.facebook === "here", instagram: p.instagram?.state === "here" };
  return out;
}

/** Lo que se envía al servidor: solo lo marcado y que no pertenezca a otro cliente. */
export function pickSelections(pages: PickPageLike[], picked: PickChoice): { pageId: string; facebook: boolean; instagram: boolean }[] {
  const out: { pageId: string; facebook: boolean; instagram: boolean }[] = [];
  for (const p of pages) {
    const c = picked[p.pageId];
    const facebook = !!c?.facebook && p.facebook !== "elsewhere";
    const instagram = !!c?.instagram && !!p.instagram && p.instagram.state !== "elsewhere";
    if (facebook || instagram) out.push({ pageId: p.pageId, facebook, instagram });
  }
  return out.sort((a, b) => a.pageId.localeCompare(b.pageId));
}

export function pickCount(pages: PickPageLike[], picked: PickChoice): number {
  return pickSelections(pages, picked).reduce((n, s) => n + (s.facebook ? 1 : 0) + (s.instagram ? 1 : 0), 0);
}

const CONNECT_ERRORS: Record<string, string> = {
  access_denied: "Cancelaste la conexión en Meta. No se conectó nada.",
  permissions: "Meta no concedió todos los permisos de publicación. Vuelve a conectar y deja marcados todos los permisos.",
  no_pages: "Meta no devolvió ninguna página. Vuelve a conectar y, en la ventana de Meta, marca las páginas que quieres usar.",
  state: "La conexión venció o no es válida. Inténtalo otra vez.",
  graph: "No se pudo hablar con Meta. Inténtalo de nuevo en unos minutos.",
  meta: "Meta canceló la conexión. Inténtalo de nuevo.",
};

/** Aviso al volver de Meta. El texto sale de una lista fija: nunca se pinta lo que venga en la URL. */
export function connectNotice(q: URLSearchParams): { tone: "ok" | "err"; text: string } | null {
  const err = q.get("error");
  if (err) return { tone: "err", text: CONNECT_ERRORS[err] ?? "No se pudo completar la conexión con Meta." };
  return null;
}
