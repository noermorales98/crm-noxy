/** Textos legibles de estados que en base de datos son códigos. Un valor desconocido se muestra tal cual. */
// VENCIDO no se guarda (se calcula, ver payment-status.ts) pero se acepta por si llega ya calculado.
const PAYMENT: Record<string, string> = {
  PENDIENTE: "Pendiente",
  RECIBIDO: "Recibido",
  CANCELADO: "Cancelado",
  VENCIDO: "Vencido",
};

const CAMPAIGN: Record<string, string> = {
  DRAFT: "Borrador",
  SENDING: "Enviando",
  COMPLETED: "Completada", // mismo nombre que la pantalla de campañas
};

const APPOINTMENT: Record<string, string> = {
  CONFIRMED: "Confirmada",
  COMPLETED: "Completada",
  CANCELLED: "Cancelada",
};

export const paymentStatusLabel = (status: string): string => PAYMENT[status] ?? status;
export const campaignStatusLabel = (status: string): string => CAMPAIGN[status] ?? status;
export const appointmentStatusLabel = (status: string): string => APPOINTMENT[status] ?? status;
