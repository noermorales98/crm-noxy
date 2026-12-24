// Personas de un correo: reglas puras (sin red ni base de datos).

/** Avisos automáticos (no-reply, notificaciones): no se ofrece guardarlos como contacto. */
export const isAutomatedSender = (address: string): boolean =>
  /^(?:[^@]*[._+-])?(?:no[._-]?reply|do[._-]?not[._-]?reply|mailer-daemon|postmaster|bounces?|notifications?|notificaciones|newsletter|alerts?)(?:[._+-][^@]*)?@/i.test(address);

/** «Ruiz, Ana» o «Ana Ruiz» → nombre y apellido; sin nombre, lo que va antes de la @. */
export function nameParts(fromName: string | null, address: string): { firstName: string; lastName: string | null } {
  const raw = (fromName ?? "").replace(/["']/g, "").trim();
  const clean = raw && !raw.includes("@") ? raw : (address.split("@")[0] ?? address).replace(/[._+-]+/g, " ").trim() || address;
  const ordered = /^[^,]+,[^,]+$/.test(clean) ? clean.split(",").reverse().map((part) => part.trim()).join(" ") : clean;
  const [firstName, ...rest] = ordered.split(/\s+/);
  return { firstName, lastName: rest.join(" ") || null };
}
