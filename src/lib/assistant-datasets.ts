// Catálogo de cifras del asistente. Puro: sin red, sin base y sin React.
//
// Regla de fondo: el modelo NUNCA escribe los números de un gráfico. Solo nombra una serie de esta lista
// (```chart {"dataset":"pipeline_etapas"}```) y el CRM la calcula con los datos de la organización de la sesión
// (src/lib/assistant-dataset-loader.ts). Un nombre que no existe o un bloque roto se queda en un aviso.
import type { ContextSection } from "./ai-agents.ts";
import { hasPermission, type ModulePermissions, type PermissionModule, type RoleName } from "./permissions.ts";

/** barras = cantidades · linea = en el tiempo · porcentaje = partes de un total · avance = 0 a 100 % por fila. */
export type ChartForm = "barras" | "linea" | "porcentaje" | "avance";
export type ChartUnit = "cantidad" | "dinero" | "porcentaje";

export type ChartPoint = {
  label: string;
  /** null = no hay dato (no es cero). */
  value: number | null;
  /** Dato de apoyo ya escrito: «$12,000 MXN», «3 de 8 tareas». */
  detail?: string;
};

export type ChartData = {
  id: DatasetId;
  title: string;
  /** Periodo o alcance: «Últimos 6 meses». */
  scope: string;
  form: ChartForm;
  unit: ChartUnit;
  currency?: string;
  points: ChartPoint[];
  /** La cifra que se lee primero. */
  headline?: { value: string; label: string };
  /** Aclaración necesaria para no malinterpretar el gráfico. */
  note?: string;
  generatedAt: string;
};

export type DatasetDef = {
  title: string;
  form: ChartForm;
  /** Otras formas válidas para los mismos números. */
  alt?: readonly ChartForm[];
  module: PermissionModule;
  section: ContextSection;
  /** Cuándo usarla, para el modelo. */
  use: string;
};

export const DATASETS = {
  pipeline_etapas: { title: "Deals abiertos por etapa", form: "barras", alt: ["porcentaje"], module: "crm", section: "ventas", use: "cuántos deals abiertos hay en cada etapa" },
  ventas_mes: { title: "Ventas ganadas por mes", form: "linea", alt: ["barras"], module: "crm", section: "ventas", use: "evolución de ventas ganadas" },
  tasa_cierre: { title: "Tasa de cierre por mes", form: "linea", alt: ["avance"], module: "crm", section: "ventas", use: "porcentaje de deals ganados frente a perdidos" },
  cobros_mes: { title: "Cobros recibidos por mes", form: "linea", alt: ["barras"], module: "crm", section: "cotizaciones", use: "dinero cobrado de deals y cotizaciones" },
  cotizaciones_estado: { title: "Cotizaciones por estado", form: "porcentaje", alt: ["barras"], module: "crm", section: "cotizaciones", use: "en qué estado están las cotizaciones" },
  cuotas_mes: { title: "Cuotas de clientes de este mes", form: "porcentaje", alt: ["barras"], module: "crm", section: "clientes", use: "cuotas mensuales cobradas, pendientes y vencidas" },
  contactos_mes: { title: "Contactos nuevos por mes", form: "linea", alt: ["barras"], module: "crm", section: "contactos", use: "crecimiento de contactos" },
  contactos_origen: { title: "Origen de los contactos", form: "porcentaje", alt: ["barras"], module: "crm", section: "contactos", use: "de dónde llegan los contactos" },
  tareas_vencimiento: { title: "Tus tareas por vencimiento", form: "barras", alt: ["porcentaje"], module: "crm", section: "tareas", use: "tareas vencidas, de hoy y próximas de la persona" },
  proyectos_avance: { title: "Avance de los proyectos", form: "avance", module: "crm", section: "proyectos", use: "porcentaje de tareas completadas por proyecto" },
  citas_estado: { title: "Citas por estado", form: "porcentaje", alt: ["barras"], module: "crm", section: "citas", use: "citas hechas, canceladas y sin asistencia" },
  contenido_estado: { title: "Contenido por estado", form: "porcentaje", alt: ["barras"], module: "content", section: "contenido", use: "piezas del mes por estado" },
  videos_vistas: { title: "Videos con más vistas", form: "barras", module: "content", section: "videos", use: "qué videos rinden más" },
} as const satisfies Record<string, DatasetDef>;

export type DatasetId = keyof typeof DATASETS;
export const DATASET_IDS = Object.keys(DATASETS) as DatasetId[];
export const isDatasetId = (x: unknown): x is DatasetId => typeof x === "string" && Object.hasOwn(DATASETS, x);
const def = (id: DatasetId): DatasetDef => DATASETS[id];

export type Viewer = { role: RoleName | null | undefined; permissions: Partial<ModulePermissions> | null | undefined };

export const canSeeDataset = (id: DatasetId, viewer: Viewer): boolean => hasPermission(viewer.role, viewer.permissions, def(id).module);

const SECTION_MODULE: Record<ContextSection, PermissionModule> = {
  contactos: "crm",
  empresas: "crm",
  ventas: "crm",
  tareas: "crm",
  citas: "crm",
  clientes: "crm",
  proyectos: "crm",
  pipelines: "crm",
  cotizaciones: "crm",
  contenido: "content",
  videos: "content",
  docs: "kb",
};

/** Secciones del resumen del CRM que la persona puede abrir por su cuenta: el asistente no ve más que ella. */
export function sectionsFor(viewer: Viewer): Set<ContextSection> {
  return new Set((Object.keys(SECTION_MODULE) as ContextSection[]).filter((s) => hasPermission(viewer.role, viewer.permissions, SECTION_MODULE[s])));
}

/** Módulo que hace falta para leer el registro abierto en una pantalla. */
export function modulePerPage(page: string): PermissionModule {
  if (page === "email") return "mail";
  if (page === "kb") return "kb";
  if (page === "content_client" || page === "content_item") return "content";
  return "crm";
}

export type ChartRequest = { dataset: DatasetId; form: ChartForm };

/** Lee un bloque ```chart. Cualquier cosa rara devuelve null; las cifras que el modelo haya escrito se ignoran. */
export function parseChartBlock(raw: string): ChartRequest | null {
  if (raw.length > 2000) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const { dataset, tipo } = parsed as Record<string, unknown>;
  if (!isDatasetId(dataset)) return null;
  const d = def(dataset);
  const wanted = d.alt?.find((f) => f === tipo);
  return { dataset, form: wanted ?? d.form };
}

const FORMS: readonly ChartForm[] = ["barras", "linea", "porcentaje", "avance"];
const UNITS: readonly ChartUnit[] = ["cantidad", "dinero", "porcentaje"];
const text = (x: unknown) => (typeof x === "string" ? x : undefined);

/** Comprueba la respuesta del servidor antes de dibujar: una forma inesperada se trata como fallo, no rompe el chat. */
export function parseChartData(raw: unknown): ChartData | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const form = FORMS.find((f) => f === r.form);
  const unit = UNITS.find((u) => u === r.unit);
  if (!isDatasetId(r.id) || !form || !unit || !Array.isArray(r.points)) return null;
  const points: ChartPoint[] = [];
  for (const p of r.points as unknown[]) {
    if (!p || typeof p !== "object") return null;
    const { label, value, detail } = p as Record<string, unknown>;
    if (typeof label !== "string") return null;
    if (value !== null && (typeof value !== "number" || !Number.isFinite(value))) return null;
    points.push({ label, value: value as number | null, detail: text(detail) });
  }
  const h = r.headline as Record<string, unknown> | undefined;
  const headline = h && typeof h.value === "string" && typeof h.label === "string" ? { value: h.value, label: h.label } : undefined;
  return { id: r.id, title: text(r.title) ?? def(r.id).title, scope: text(r.scope) ?? "", form, unit, currency: text(r.currency), points, headline, note: text(r.note), generatedAt: text(r.generatedAt) ?? "" };
}

/** Sin nada que dibujar: ni un dato, o cantidades todas en cero. Un 0 % sí es un dato: «0 de 4 ganados». */
export const isEmptyChart = ({ points, unit }: Pick<ChartData, "points" | "unit">): boolean => points.every((p) => (unit === "porcentaje" ? p.value === null : !p.value));

/** Porcentajes enteros que siempre suman 100 (resto mayor). Todo en cero → todo en cero. */
export function sharesOf(points: readonly ChartPoint[]): number[] {
  const values = points.map((p) => Math.max(0, p.value ?? 0));
  const total = values.reduce((a, b) => a + b, 0);
  if (total <= 0) return values.map(() => 0);
  const exact = values.map((v) => (v / total) * 100);
  const out = exact.map(Math.floor);
  let left = 100 - out.reduce((a, b) => a + b, 0);
  for (const i of exact.map((v, i) => [v - Math.floor(v), i] as const).sort((a, b) => b[0] - a[0]).map(([, i]) => i)) {
    if (left-- <= 0) break;
    out[i]++;
  }
  return out;
}

export function formatValue(value: number | null, unit: ChartUnit, currency?: string): string {
  if (value === null) return "Sin dato";
  if (unit === "porcentaje") return `${Math.round(value)} %`;
  const n = value.toLocaleString("es-MX", { maximumFractionDigits: 2 });
  return unit === "dinero" ? `$${n}${currency ? ` ${currency}` : ""}` : n;
}

/** Qué cambió, ya comparado: el modelo cita la diferencia en vez de deducirla. Vacío si no hay dos meses que comparar. */
export function changeLine({ form, points, unit, currency }: Pick<ChartData, "form" | "points" | "unit" | "currency">): string {
  if (form !== "linea" || points.length < 2) return "";
  const say = (v: number | null) => formatValue(v, unit, currency);
  const [before, now] = points.slice(-2);
  const known = points.filter((p): p is ChartPoint & { value: number } => p.value !== null);
  const best = known.reduce<(ChartPoint & { value: number }) | null>((a, p) => (!a || p.value > a.value ? p : a), null);
  const move = before.value === null || now.value === null ? "no se pueden comparar" : now.value === before.value ? "igual" : `${now.value > before.value ? "sube" : "baja"} ${unit === "porcentaje" ? `${Math.round(Math.abs(now.value - before.value))} puntos` : say(Math.abs(now.value - before.value))}`;
  const top = best && known.filter((p) => p.value === best.value).length === 1 ? ` Mes más alto: ${best.label} (${say(best.value)}).` : "";
  return `Cambio: ${now.label} (mes en curso) ${say(now.value)} frente a ${before.label} ${say(before.value)}, ${move}.${top}`;
}

/** Una línea por serie, con sus números y porcentajes ya calculados, para que el modelo cite en vez de estimar. */
export function figureLine(d: ChartData): string {
  const head = `- ${d.id} | ${d.title}${d.scope ? ` (${d.scope})` : ""}`;
  if (isEmptyChart(d)) return `${head}: ${d.points.some((p) => p.value === 0) ? "todo en cero" : "sin datos todavía"}`;
  const shares = d.form === "porcentaje" ? sharesOf(d.points) : null;
  const body = d.points.map((p, i) => `${p.label.replace(/\s+/g, " ").slice(0, 60)} ${formatValue(p.value, d.unit, d.currency)}${shares ? ` (${shares[i]} %)` : ""}${p.detail ? ` [${p.detail}]` : ""}`).join("; ");
  return `${head}: ${body}${d.headline ? `. ${d.headline.label}: ${d.headline.value}` : ""}${d.note ? `. ${d.note}` : ""}${changeLine(d) ? `${d.note ? "" : "."} ${changeLine(d)}` : ""}`;
}

/** Las cifras y cómo pedir un gráfico. Vacío si la persona (o el agente) no puede ver ninguna serie. */
export function figuresPrompt(figures: readonly { id: DatasetId; line: string }[]): string {
  if (!figures.length) return "";
  return [
    "=== CIFRAS EXACTAS DEL CRM ===",
    "Calculadas ahora sobre todos los registros. Si preguntan cuánto, cuántos o qué porcentaje, usa estas; no las estimes ni las recalcules a partir de las listas del resumen.",
    ...figures.map((f) => f.line),
    "",
    "=== GRÁFICOS ===",
    "Puedes mostrar un gráfico con un bloque de código de lenguaje `chart` que solo nombra la serie:",
    "```chart",
    `{"dataset":"${figures[0].id}"}`,
    "```",
    "El CRM pone los números. Nunca escribas cifras dentro del bloque ni inventes una serie.",
    `Series disponibles: ${figures.map(({ id }) => `${id} (${def(id).use}${def(id).alt ? `; "tipo" opcional: ${def(id).alt!.join(" o ")}` : ""})`).join(", ")}.`,
    "Úsalo cuando comparen, pidan una evolución o un porcentaje, o cuando ayude a decidir: como mucho 2 por respuesta, después de decir la conclusión en una frase. Si la serie no tiene datos o lo que piden no está en la lista, dilo y no pongas gráfico.",
  ].join("\n");
}
