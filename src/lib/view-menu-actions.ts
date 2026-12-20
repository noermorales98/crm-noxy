import { MAX_VIEWS, NAME_MAX_LENGTH, canDeleteView, normalizeName, type PresetKey, type StartFrom } from "./dashboard-views.ts";

export type ViewMenuAction = "rename" | "restore" | "delete";

/** Acciones del menú «⋯» de la vista activa, en el orden en que se muestran (la destructiva va al final). */
export function viewMenuActions(view: { preset: PresetKey | null }, count: number): ViewMenuAction[] {
  const actions: ViewMenuAction[] = ["rename"];
  if (view.preset !== null) actions.push("restore");
  if (canDeleteView(count)) actions.push("delete");
  return actions;
}

/** Cuerpo de «crear vista»: nombre recortado y el punto de partida elegido. */
export function buildCreatePayload(input: { name: string; from: StartFrom; copyOf?: string }): { name: string; from: StartFrom; copyOf?: string } {
  const base = { name: normalizeName(input.name), from: input.from };
  return input.copyOf ? { ...base, copyOf: input.copyOf } : base;
}

/** Nombre propuesto para la copia de una vista: «Copia de X», acortado para caber en el límite. */
export function copyName(name: string): string {
  return `Copia de ${name}`.slice(0, NAME_MAX_LENGTH).trimEnd();
}

export function maxViewsMessage(): string {
  return `Llegaste al máximo de ${MAX_VIEWS} vistas. Borra una para crear otra.`;
}
