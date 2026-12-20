import { MAX_VIEWS, canDeleteView, normalizeName, type PresetKey, type StartFrom } from "./dashboard-views.ts";

export type ViewMenuAction = "rename" | "restore" | "delete";

/** Acciones del menú «⋯» de la vista activa, en el orden en que se muestran (la destructiva va al final). */
export function viewMenuActions(view: { preset: PresetKey | null }, count: number): ViewMenuAction[] {
  const actions: ViewMenuAction[] = ["rename"];
  if (view.preset !== null) actions.push("restore");
  if (canDeleteView(count)) actions.push("delete");
  return actions;
}

/** Cuerpo de «crear vista»: nombre recortado y el punto de partida elegido. */
export function buildCreatePayload(input: { name: string; from: StartFrom }): { name: string; from: StartFrom } {
  return { name: normalizeName(input.name), from: input.from };
}

export function maxViewsMessage(): string {
  return `Llegaste al máximo de ${MAX_VIEWS} vistas. Borra una para crear otra.`;
}
