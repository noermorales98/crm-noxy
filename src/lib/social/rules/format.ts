// Reglas de formato por red (T101). Pura: sin red ni base de datos.
// Límites leídos de la documentación oficial de Meta el 2026-12-03 (plan fase 2, §1):
//   Instagram — Reel: 3 s–15 min, ≤ 300 MB · historia de video: 3–60 s, ≤ 100 MB · historia de imagen: JPEG ≤ 8 MB.
//   Facebook — Reel: 3–90 s, proporción 9:16 a 16:9, mínimo 540 px · historia: ≤ 60 s, foto ≤ 10 MB · video normal: sin límites publicados.
// Lo que la documentación no dice no se rechaza de antemano: lo rechaza Meta y se traduce su motivo.
// @ts-expect-error Node runner requires an explicit extension.
import { validateImage } from "./image.ts";

export type FormatNetwork = "INSTAGRAM" | "FACEBOOK";
export type FormatKind = "IMAGE" | "CAROUSEL" | "REEL" | "STORY" | "VIDEO";
export type FormatFile = { contentType: string; bytes: number; width?: number; height?: number; durationSec?: number };
export type FormatCheck = { ok: true } | { ok: false; code: "count" | "format" | "size" | "duration" | "ratio" | "resolution" | "width" | "unreadable"; message: string; fileIndex?: number };

export type PostKind = "POST" | "REEL" | "STORY" | "VIDEO";
/** Formato a validar según el tipo de publicación y cuántos archivos lleva: una publicación con varias imágenes es un carrusel. */
export function formatKindOf(postKind: PostKind | undefined, files: number): FormatKind {
  return postKind === undefined || postKind === "POST" ? (files > 1 ? "CAROUSEL" : "IMAGE") : postKind;
}

/** Carrusel de la dueña (2026-12-03): de 2 a 10 imágenes. Instagram admite hasta 20; subirlo es cambiar esta constante. */
export const CAROUSEL_MIN = 2;
export const CAROUSEL_MAX = 10;

const MB = 1024 * 1024;
const NAME: Record<FormatNetwork, string> = { INSTAGRAM: "Instagram", FACEBOOK: "Facebook" };
const VIDEO_TYPES = ["video/mp4", "video/quicktime"];
const IG_REEL_MAX_BYTES = 300 * MB;
const IG_REEL_MAX_SEC = 15 * 60;
const IG_STORY_MAX_BYTES = 100 * MB;
const IG_STORY_IMAGE_MAX_BYTES = 8 * MB;
const FB_STORY_IMAGE_MAX_BYTES = 10 * MB;
const FB_REEL_MAX_SEC = 90;
const STORY_MAX_SEC = 60;
const MIN_SEC = 3;
const FB_REEL_MIN_SIDE = 540;
const FB_RATIO_MIN = 9 / 16;
const FB_RATIO_MAX = 16 / 9;
const EPS = 1e-9;

type Fail = Exclude<FormatCheck, { ok: true }>;
const fail = (code: Fail["code"], message: string, fileIndex?: number): FormatCheck => (fileIndex === undefined ? { ok: false, code, message } : { ok: false, code, message, fileIndex });
const OK: FormatCheck = { ok: true };
const isVideo = (f: FormatFile) => f.contentType.toLowerCase().startsWith("video/");

function exactlyOne(files: FormatFile[], what: string): FormatCheck | null {
  return files.length === 1 ? null : fail("count", `${what} lleva exactamente un archivo.`);
}

function imageCheck(f: FormatFile, network: FormatNetwork, index: number | undefined): FormatCheck {
  const r = validateImage({ contentType: f.contentType, bytes: f.bytes, width: f.width ?? NaN, height: f.height ?? NaN }, [network]);
  if (r.ok) return OK;
  const label = index === undefined ? "" : `Imagen ${index + 1}: `;
  return fail(r.code, label + r.message, index);
}

function videoType(f: FormatFile, network: FormatNetwork): FormatCheck | null {
  if (!VIDEO_TYPES.includes(f.contentType.toLowerCase())) return fail("format", `${NAME[network]} acepta video MP4 o MOV. Exporta el video en MP4.`);
  return null;
}

function duration(f: FormatFile, network: FormatNetwork, max: number): FormatCheck | null {
  if (typeof f.durationSec !== "number" || !Number.isFinite(f.durationSec) || f.durationSec <= 0) return fail("unreadable", "No se pudo leer la duración del video. Prueba con otro archivo MP4.");
  if (f.durationSec < MIN_SEC || f.durationSec > max) {
    const top = max >= 120 ? `${Math.round(max / 60)} minutos` : `${max} segundos`;
    return fail("duration", `${NAME[network]} admite videos de ${MIN_SEC} segundos a ${top}. Recorta el video.`);
  }
  return null;
}

function reel(f: FormatFile, network: FormatNetwork): FormatCheck {
  const t = videoType(f, network);
  if (t) return t;
  const d = duration(f, network, network === "INSTAGRAM" ? IG_REEL_MAX_SEC : FB_REEL_MAX_SEC);
  if (d) return d;
  if (network === "INSTAGRAM") {
    if (f.bytes > IG_REEL_MAX_BYTES) return fail("size", "Instagram admite Reels de hasta 300 MB. Comprime el video.");
    return OK;
  }
  if (typeof f.width === "number" && typeof f.height === "number" && f.width > 0 && f.height > 0) {
    const ratio = f.width / f.height;
    if (ratio < FB_RATIO_MIN - EPS || ratio > FB_RATIO_MAX + EPS) return fail("ratio", "Facebook acepta Reels con proporción entre 9:16 y 16:9. Recorta el video.");
    if (Math.min(f.width, f.height) < FB_REEL_MIN_SIDE) return fail("resolution", "Facebook pide Reels de al menos 540 px de lado corto. Usa un video de mayor resolución.");
  }
  return OK;
}

function story(f: FormatFile, network: FormatNetwork): FormatCheck {
  if (!isVideo(f)) {
    const type = f.contentType.toLowerCase();
    if (network === "INSTAGRAM") {
      if (type !== "image/jpeg") return fail("format", "Las historias de Instagram con imagen aceptan solo JPEG.");
      if (f.bytes > IG_STORY_IMAGE_MAX_BYTES) return fail("size", "Las historias de Instagram admiten imágenes de hasta 8 MB. Comprime la imagen.");
      return OK;
    }
    if (type !== "image/jpeg" && type !== "image/png") return fail("format", "Las historias de Facebook con imagen aceptan JPEG o PNG.");
    if (f.bytes > FB_STORY_IMAGE_MAX_BYTES) return fail("size", "Las historias de Facebook admiten imágenes de hasta 10 MB. Comprime la imagen.");
    return OK;
  }
  const t = videoType(f, network);
  if (t) return t;
  const d = duration(f, network, STORY_MAX_SEC);
  if (d) return d;
  if (network === "INSTAGRAM" && f.bytes > IG_STORY_MAX_BYTES) return fail("size", "Las historias de Instagram admiten video de hasta 100 MB. Comprime el video.");
  return OK;
}

/** Revisa un formato en UNA red. */
export function checkFormat(kind: FormatKind, files: FormatFile[], network: FormatNetwork): FormatCheck {
  switch (kind) {
    case "IMAGE": {
      const c = exactlyOne(files, "Una publicación con imagen");
      if (c) return c;
      if (isVideo(files[0])) return fail("format", "Esta publicación lleva una imagen, no un video.", 0);
      return imageCheck(files[0], network, undefined);
    }
    case "CAROUSEL": {
      if (files.length < CAROUSEL_MIN || files.length > CAROUSEL_MAX) return fail("count", `Un carrusel lleva de ${CAROUSEL_MIN} a ${CAROUSEL_MAX} imágenes.`);
      for (let i = 0; i < files.length; i++) {
        if (isVideo(files[i])) return fail("format", `Imagen ${i + 1}: el carrusel solo admite imágenes.`, i);
        const r = imageCheck(files[i], network, i);
        if (!r.ok) return r;
      }
      return OK;
    }
    case "REEL": {
      const c = exactlyOne(files, "Un Reel");
      if (c) return c;
      return reel(files[0], network);
    }
    case "STORY": {
      const c = exactlyOne(files, "Una historia");
      if (c) return c;
      return story(files[0], network);
    }
    case "VIDEO": {
      const c = exactlyOne(files, "Un video");
      if (c) return c;
      // En Instagram un video de feed se publica como Reel; en Facebook la documentación no publica límites: solo el tipo.
      return network === "INSTAGRAM" ? reel(files[0], network) : videoType(files[0], network) ?? OK;
    }
  }
}

/** Revisa un formato en varias redes: cada una por separado y en cuáles se puede publicar. */
export function validateFormat(kind: FormatKind, files: FormatFile[], networks: FormatNetwork[]): { ok: boolean; publishable: FormatNetwork[]; byNetwork: Partial<Record<FormatNetwork, FormatCheck>> } {
  const byNetwork: Partial<Record<FormatNetwork, FormatCheck>> = {};
  const publishable: FormatNetwork[] = [];
  for (const n of networks) {
    const r = checkFormat(kind, files, n);
    byNetwork[n] = r;
    if (r.ok) publishable.push(n);
  }
  return { ok: networks.length > 0 && publishable.length === networks.length, publishable, byNetwork };
}
