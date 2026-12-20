/** Vistas de Inicio: lógica pura (sin Prisma ni .tsx). */
export const MAX_VIEWS = 8;
export type PresetKey = "mi-dia" | "ventas" | "contenido";
export type StartFrom = PresetKey | "empty";
export type Catalog = {
  widgetIds: ReadonlySet<string>;
  tabIds: ReadonlySet<string>;
  defaultWidgets: readonly string[];
  defaultTabs: readonly string[];
};
export type DashboardViewDTO = {
  id: string;
  name: string;
  preset: PresetKey | null;
  widgets: string[];
  tabs: string[];
  position: number;
};
export type ViewRow = { id: string; name: string; preset: string | null; widgets: unknown; tabs: unknown; position: number };
export type NewRow = {
  name: string;
  nameKey: string;
  preset: PresetKey | null;
  widgets: string[];
  tabs: string[];
  position: number;
};
export type Ctx = { userId: string; orgId: string; catalog: Catalog };
export type ViewResult = { views: DashboardViewDTO[]; activeId: string };
export type ViewErrorCode = "name" | "limit" | "last" | "not-found" | "not-restorable";
export class ViewError extends Error {
  readonly code: ViewErrorCode;
  constructor(code: ViewErrorCode, message?: string) {
    super(message ?? code);
    this.name = "ViewError";
    this.code = code;
  }
}
export type NameError = "empty" | "too-long" | "duplicate";

export const NAME_MAX_LENGTH = 30;

const PRESET_NAMES: Record<PresetKey, string> = { "mi-dia": "Mi día", ventas: "Ventas", contenido: "Contenido" };
const PRESET_ORDER: readonly PresetKey[] = ["mi-dia", "ventas", "contenido"];

const PRESET_WIDGETS: Record<PresetKey, readonly string[]> = {
  // «Hoy» ya lista tareas, citas, seguimientos y contenido del día: aquí van las cifras y lo que «Hoy» no tiene (F5).
  "mi-dia": ["tasks_pending", "appointments_upcoming", "followups_overdue", "payments_pending", "recent_activity"],
  ventas: [
    "pipeline_value",
    "closing_rate",
    "revenue_month",
    "payments_pending",
    "deals_by_stage",
    "followups_overdue_list",
    "recent_payments_widget",
  ],
  contenido: [
    "content_due_today",
    "content_pending_month",
    "content_calendars_active",
    "week_content",
    "content_in_editing",
    "content_upcoming",
  ],
};

function isPresetKey(value: unknown): value is PresetKey {
  return value === "mi-dia" || value === "ventas" || value === "contenido";
}

/** Diseño de una vista nueva; devuelve arrays propios (no comparte referencias). */
export function startingLayout(from: StartFrom, tabs: readonly string[]): { widgets: string[]; tabs: string[] } {
  if (from === "empty") return { widgets: [], tabs: [] };
  return { widgets: [...PRESET_WIDGETS[from]], tabs: [...tabs] };
}

export function presetName(key: PresetKey): string {
  return PRESET_NAMES[key];
}

// Controles (\p{Cc}) y marcas de dirección bidi: invisibles que falsean el nombre. El ZWJ (U+200D) se conserva: une los emojis compuestos.
const INVISIBLE = /[\p{Cc}\u202A-\u202E\u2066-\u2069\u200E\u200F]/gu;
const VISIBLE = /[\p{L}\p{N}\p{P}\p{S}]/u;

export function normalizeName(raw: string): string {
  return raw.replace(INVISIBLE, "").trim();
}

/** Clave de comparación: sin acentos (NFD sin marcas combinadas), minúsculas y recortada. */
export function nameKey(raw: string): string {
  return normalizeName(raw)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

export function validateViewName(
  raw: string,
  existing: { id: string; name: string }[],
  selfId?: string,
): { ok: true; name: string } | { ok: false; reason: NameError } {
  const name = normalizeName(raw);
  if (name.length === 0 || !VISIBLE.test(name)) return { ok: false, reason: "empty" };
  if (name.length > NAME_MAX_LENGTH) return { ok: false, reason: "too-long" };
  const key = nameKey(name);
  if (key.length === 0) return { ok: false, reason: "empty" };
  if (existing.some((v) => v.id !== selfId && nameKey(v.name) === key)) return { ok: false, reason: "duplicate" };
  return { ok: true, name };
}

export function nameErrorMessage(reason: NameError): string {
  switch (reason) {
    case "empty":
      return "Escribe un nombre";
    case "too-long":
      return `Máximo ${NAME_MAX_LENGTH} caracteres`;
    case "duplicate":
      return "Ya tienes una vista con ese nombre";
  }
}

export function canCreateView(count: number): boolean {
  return count < MAX_VIEWS;
}

export function canDeleteView(count: number): boolean {
  return count > 1;
}

function keepKnown(value: unknown, known: ReadonlySet<string>): string[] | null {
  if (!Array.isArray(value)) return null;
  return value.filter((id): id is string => typeof id === "string" && known.has(id));
}

export function resolveViews(
  rows: ViewRow[],
  legacy: { widgets: unknown; tabs: unknown } | null,
  catalog: Catalog,
): DashboardViewDTO[] {
  if (rows.length === 0) {
    return PRESET_ORDER.map((key, position) => {
      const base = startingLayout(key, catalog.defaultTabs);
      let { widgets, tabs } = base;
      if (key === "mi-dia" && legacy) {
        widgets = keepKnown(legacy.widgets, catalog.widgetIds) ?? widgets;
        tabs = keepKnown(legacy.tabs, catalog.tabIds) ?? tabs;
      }
      return { id: `preset:${key}`, name: PRESET_NAMES[key], preset: key, widgets, tabs, position };
    });
  }
  return [...rows]
    .sort((a, b) => a.position - b.position)
    .map((row) => {
      const preset = isPresetKey(row.preset) ? row.preset : null;
      const fallback = startingLayout(preset ?? "empty", catalog.defaultTabs);
      return {
        id: row.id,
        name: row.name,
        preset,
        widgets: keepKnown(row.widgets, catalog.widgetIds) ?? fallback.widgets,
        tabs: keepKnown(row.tabs, catalog.tabIds) ?? fallback.tabs,
        position: row.position,
      };
    });
}

export function pickActiveView(views: DashboardViewDTO[], activeId: string | null | undefined): DashboardViewDTO {
  return views.find((v) => v.id === activeId) ?? views[0];
}

/** Id de la vista que queda activa tras borrar: la anterior; si era la primera, la siguiente. */
export function nextActiveAfterDelete(views: DashboardViewDTO[], deletedId: string): string {
  const index = views.findIndex((v) => v.id === deletedId);
  const rest = views.filter((v) => v.id !== deletedId);
  if (rest.length === 0) return "";
  if (index <= 0) return rest[0].id;
  return rest[index - 1].id;
}
