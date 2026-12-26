/** Ancho y separación comunes a todas las secciones de la ficha de proyecto. */
export const projectSection = "mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-4 sm:px-6 sm:py-5";

type Named = { id: string; name: string };

/** Proyecto tal como lo reciben la cabecera, el resumen y «Editar proyecto». Todo se puede pasar del servidor al navegador. */
export type ProjectInfo = {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  isPublic: boolean;
  company: Named | null;
  contact: Named | null;
  client: Named | null;
  mailAccount: Named | null;
  /** Deal ganado que creó el proyecto. */
  deal: Named | null;
};

/** Módulos que puede ver quien mira. */
export type ProjectAccess = { kb: boolean; mail: boolean; vault: boolean };

export type ProjectActivityRow = {
  id: string;
  type: "NOTE" | "PROJECT_CREATED" | "TASK_CREATED" | "TASK_COMPLETED" | "ASSOCIATIONS_UPDATED";
  description: string;
  createdAt: string;
  icon: string | null;
  tags: string[] | null;
  eventDate: string | null;
  createdBy: { name: string | null } | null;
};

/** Día del evento de una nota. Se guarda como medianoche UTC: en hora local saldría el día anterior. */
export const eventDay = (iso: string) => new Date(iso).toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
