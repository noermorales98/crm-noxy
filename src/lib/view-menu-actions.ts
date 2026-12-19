import { canDeleteView, type PresetKey } from "./dashboard-views.ts";

export type ViewMenuAction = "rename" | "restore" | "delete";

/** Acciones del menú «⋯» de la vista activa, en el orden en que se muestran (la destructiva va al final). */
export function viewMenuActions(view: { preset: PresetKey | null }, count: number): ViewMenuAction[] {
  const actions: ViewMenuAction[] = ["rename"];
  if (view.preset !== null) actions.push("restore");
  if (canDeleteView(count)) actions.push("delete");
  return actions;
}
