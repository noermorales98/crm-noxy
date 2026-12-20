import { presetName, type PresetKey } from "./dashboard-views.ts";

const NAMED = 4;

function count(n: number, one: string, many: string): string {
  return n === 1 ? `1 ${one}` : `${n} ${many}`;
}

/** Texto del aviso de «Borrar la vista»: qué se pierde y cómo recuperarlo (F31). */
export function deleteViewMessage(view: { widgets: string[]; tabs: string[]; preset: PresetKey | string | null }, labelOf: (id: string) => string): string {
  const { widgets, tabs } = view;
  if (widgets.length === 0 && tabs.length === 0) return "La vista está vacía: no se pierde ningún widget. Esta acción no se puede deshacer.";
  const named = widgets.slice(0, NAMED).map(labelOf);
  const rest = widgets.length - named.length;
  const list = rest > 0 ? `${named.join(", ")} y ${rest} más` : named.join(", ");
  const parts: string[] = [];
  if (widgets.length > 0) parts.push(`${count(widgets.length, "widget", "widgets")} (${list})`);
  if (tabs.length > 0) parts.push(count(tabs.length, "pestaña", "pestañas"));
  const recover =
    view.preset === "mi-dia" || view.preset === "ventas" || view.preset === "contenido"
      ? `Para recuperarla, crea una vista nueva con el punto de partida «${presetName(view.preset)}».`
      : "Para recuperarla tendrías que crear otra vista y agregar de nuevo esos widgets.";
  return `Se borra con ${parts.join(" y ")}. Esta acción no se puede deshacer. ${recover}`;
}
