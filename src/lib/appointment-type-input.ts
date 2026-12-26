import { foldText } from "./vault-ui.ts";

export const DURATIONS = [15, 20, 30, 45, 60, 90, 120];

/** Dirección del enlace a partir de un texto: «Asesoría de diseño» → «asesoria-de-diseno». */
export const slugify = (text: string) =>
  foldText(text).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");

export type TypeField = "name" | "slug" | "duration" | "scheduleId" | "bufferAfter" | "maxAdvanceDays";

const whole = (value: unknown) => (value === "" || value === null || value === undefined ? NaN : Number(value));

/**
 * Datos de un tipo de cita. Al crear (`partial` falso) exige lo básico; al editar solo mira lo que llega, así cambiar el
 * nombre o pausarlo no toca lo demás.
 */
export function parseAppointmentType(body: Record<string, unknown>, partial: boolean): { ok: true; value: Record<string, unknown> } | { ok: false; field: TypeField; error: string } {
  const value: Record<string, unknown> = {};
  const has = (key: string) => !partial || body[key] !== undefined;
  const fail = (field: TypeField, error: string) => ({ ok: false as const, field, error });
  const text = (key: string) => (typeof body[key] === "string" ? (body[key] as string).trim() : "");

  if (has("name")) {
    if (!text("name")) return fail("name", "Escribe un nombre.");
    value.name = text("name").slice(0, 120);
  }
  if (has("duration")) {
    const minutes = whole(body.duration);
    if (!Number.isInteger(minutes) || minutes < 5 || minutes > 480) return fail("duration", "La duración va de 5 a 480 minutos.");
    value.duration = minutes;
  }
  if (has("scheduleId")) {
    if (!text("scheduleId")) return fail("scheduleId", "Elige un horario.");
    value.scheduleId = text("scheduleId");
  }
  if (has("slug")) {
    const slug = text("slug");
    if (!slug || slugify(slug) !== slug) return fail("slug", "Usa solo letras sin acento, números y guiones.");
    value.slug = slug;
  }
  if (has("bufferAfter")) {
    const minutes = partial || body.bufferAfter !== undefined ? whole(body.bufferAfter === "" ? 0 : body.bufferAfter) : 0;
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 480) return fail("bufferAfter", "El descanso va de 0 a 480 minutos.");
    value.bufferAfter = minutes;
  }
  if (has("maxAdvanceDays")) {
    const days = partial || body.maxAdvanceDays !== undefined ? whole(body.maxAdvanceDays) : 30;
    if (!Number.isInteger(days) || days < 1 || days > 365) return fail("maxAdvanceDays", "Los días de antelación van de 1 a 365.");
    value.maxAdvanceDays = days;
  }
  if (body.description !== undefined) value.description = text("description") || null;
  if (body.location !== undefined) value.location = text("location").slice(0, 190) || null;
  if (body.companyId !== undefined) value.companyId = text("companyId") || null;
  if (typeof body.color === "string" && /^#[0-9a-f]{6}$/i.test(body.color)) value.color = body.color;
  if (typeof body.isActive === "boolean") value.isActive = body.isActive;
  return { ok: true, value };
}
