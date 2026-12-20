// Aviso al invitado cuando se cancela una cita. Función pura: la ruta solo lo envía.

const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function hasEmail(value: string | null | undefined): boolean {
  return typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function buildCancellationEmail(input: { guestName: string; title: string; startTime: Date; timezone: string }): { subject: string; html: string } {
  let when: string;
  try {
    when = new Intl.DateTimeFormat("es-MX", { dateStyle: "full", timeStyle: "short", timeZone: input.timezone }).format(input.startTime);
  } catch {
    when = new Intl.DateTimeFormat("es-MX", { dateStyle: "full", timeStyle: "short", timeZone: "UTC" }).format(input.startTime) + " (UTC)";
  }
  const name = escapeHtml(input.guestName.trim() || "hola");
  const title = escapeHtml(input.title.trim() || "tu cita");
  return {
    subject: `Cita cancelada: ${input.title.trim() || "tu cita"}`,
    html: `<p>Hola ${name},</p><p>Se canceló la cita «${title}» que estaba programada para el ${escapeHtml(when)}.</p><p>Si quieres reagendarla, responde a este correo y te contestará quien la canceló.</p>`,
  };
}
