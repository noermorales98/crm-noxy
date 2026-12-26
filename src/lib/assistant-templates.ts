// Plantillas del asistente: peticiones listas para tareas frecuentes del CRM. Puro.
//
// Diferencia con las habilidades (/comandos, ai-skills.ts): una habilidad son instrucciones largas que se guardan y se
// editan en Ajustes; una plantilla es un mensaje ya escrito. El selector enseña las dos juntas y no repite tareas.
import type { AgentId } from "./ai-agents.ts";
import type { AiSkill } from "./ai-skills.ts";
import { hasPermission, type PermissionModule } from "./permissions.ts";
import type { DatasetId, Viewer } from "./assistant-datasets.ts";

export const TEMPLATE_AREAS = ["Ventas", "Cobros", "Agenda y tareas", "Contenido"] as const;
export type TemplateArea = (typeof TEMPLATE_AREAS)[number];

export type AssistantTemplate = {
  id: string;
  area: TemplateArea;
  title: string;
  hint: string;
  /** Un hueco se escribe entre corchetes: «[cliente]». Sin huecos, se envía al tocarla. */
  prompt: string;
  agent: AgentId;
  module: PermissionModule;
  /** Gráficos que la respuesta trae siempre: los pone el CRM, no el modelo (assistant-answer.ts). */
  charts?: readonly DatasetId[];
};

export const TEMPLATES: readonly AssistantTemplate[] = [
  { id: "ventas-estado", area: "Ventas", title: "Cómo van las ventas", hint: "Evolución de 6 meses y tasa de cierre", prompt: "¿Cómo van las ventas? Muéstrame la evolución por mes y la tasa de cierre, y dime qué cambió.", agent: "ventas", module: "crm", charts: ["ventas_mes", "tasa_cierre"] },
  { id: "pipeline", area: "Ventas", title: "Pipeline por etapa", hint: "Dónde se acumulan los deals abiertos", prompt: "Muéstrame los deals abiertos por etapa en un gráfico y dime dónde se están acumulando.", agent: "ventas", module: "crm", charts: ["pipeline_etapas"] },
  { id: "deals-quietos", area: "Ventas", title: "Deals sin movimiento", hint: "A quién escribir hoy y qué decirle", prompt: "¿Qué deals llevan más de una semana sin movimiento? Dime qué hacer con cada uno, empezando por el más importante.", agent: "ventas", module: "crm" },
  { id: "origen-contactos", area: "Ventas", title: "De dónde llegan los contactos", hint: "Porcentaje por origen", prompt: "¿De dónde llegan nuestros contactos? Muéstrame el porcentaje por origen.", agent: "ventas", module: "crm", charts: ["contactos_origen"] },
  { id: "preparar-llamada", area: "Ventas", title: "Preparar una llamada", hint: "Todo lo que hay de una persona o empresa", prompt: "Prepárame para una llamada con [persona o empresa]: quién es, en qué quedamos, qué está pendiente y tres preguntas para hacerle.", agent: "ventas", module: "crm" },
  { id: "cobros", area: "Cobros", title: "Cobros del periodo", hint: "Lo cobrado mes a mes", prompt: "¿Cuánto hemos cobrado en los últimos 6 meses? Muéstralo por mes.", agent: "cotizaciones", module: "crm", charts: ["cobros_mes"] },
  { id: "cuotas", area: "Cobros", title: "Cuotas pendientes", hint: "Quién debe y quién está por vencer", prompt: "¿Qué clientes tienen su cuota de este mes pendiente o vencida? Muéstrame también el porcentaje cobrado.", agent: "cotizaciones", module: "crm", charts: ["cuotas_mes"] },
  { id: "cotizaciones", area: "Cobros", title: "Cotizaciones sin respuesta", hint: "Cuáles siguen esperando", prompt: "¿Qué cotizaciones están enviadas sin respuesta? Muéstrame cómo se reparten por estado y a cuál conviene dar seguimiento primero.", agent: "cotizaciones", module: "crm", charts: ["cotizaciones_estado"] },
  { id: "mi-dia", area: "Agenda y tareas", title: "Organiza mi día", hint: "Citas, tareas y lo más urgente", prompt: "Organiza mi día: mis citas de hoy, mis tareas de hoy y las vencidas, en el orden en que conviene hacerlas.", agent: "agenda", module: "crm" },
  { id: "tareas-vencidas", area: "Agenda y tareas", title: "Tareas vencidas", hint: "Qué hacer, mover o cerrar", prompt: "Resume mis tareas por vencimiento con un gráfico y dime qué hacer con las vencidas.", agent: "proyectos", module: "crm", charts: ["tareas_vencimiento"] },
  { id: "avance-proyectos", area: "Agenda y tareas", title: "Avance de proyectos", hint: "Porcentaje de cada uno", prompt: "¿Cómo van los proyectos? Muéstrame el avance de cada uno y cuáles necesitan atención.", agent: "proyectos", module: "crm", charts: ["proyectos_avance"] },
  { id: "asistencia", area: "Agenda y tareas", title: "Asistencia a citas", hint: "Hechas, canceladas y sin asistencia", prompt: "¿Cómo fue la asistencia a las citas en los últimos 30 días? Muéstrame los porcentajes.", agent: "agenda", module: "crm", charts: ["citas_estado"] },
  { id: "contenido-mes", area: "Contenido", title: "Contenido del mes", hint: "Qué falta por editar, aprobar o subir", prompt: "¿Cómo va el contenido de este mes? Muéstrame las piezas por estado y cuáles van atrasadas.", agent: "contenido", module: "content", charts: ["contenido_estado"] },
  { id: "videos-rinden", area: "Contenido", title: "Qué videos rinden más", hint: "Los más vistos y qué tienen en común", prompt: "¿Qué videos rinden más? Muéstrame los más vistos y dime qué tienen en común sus ganchos.", agent: "contenido", module: "content", charts: ["videos_vistas"] },
  { id: "ideas-marca", area: "Contenido", title: "Ideas para una marca", hint: "Cinco piezas con su gancho", prompt: "Propón 5 ideas de contenido para [marca], con tipo de pieza y gancho.", agent: "contenido", module: "content" },
];

/** Las cuatro que se ven sin abrir nada en un chat nuevo. */
export const FEATURED = ["mi-dia", "ventas-estado", "cuotas", "contenido-mes"] as const;

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** La plantilla que se envió tal cual, o undefined si la persona escribió otra cosa. */
export const templateByPrompt = (text: string): AssistantTemplate | undefined => TEMPLATES.find((t) => t.prompt === text.trim());

export const visibleTemplates = (viewer: Viewer): AssistantTemplate[] => TEMPLATES.filter((t) => hasPermission(viewer.role, viewer.permissions, t.module));

/** Las destacadas que la persona puede usar; si le faltan permisos, se completa con otras suyas. Se envían al tocarlas, así que ninguna tiene huecos. */
export function featuredTemplates(viewer: Viewer, max = 4): AssistantTemplate[] {
  const mine = visibleTemplates(viewer).filter((t) => !firstBlank(t.prompt));
  const first = FEATURED.flatMap((id) => mine.filter((t) => t.id === id));
  return [...first, ...mine.filter((t) => !first.includes(t))].slice(0, max);
}

export type PickerItem = { kind: "template"; template: AssistantTemplate } | { kind: "skill"; skill: AiSkill };
export type PickerGroup = { label: string; items: PickerItem[] };

/**
 * Lo que enseña el selector: plantillas por área y al final las habilidades activas. En el chat de un agente solo salen
 * las suyas, porque los demás datos no los ve y contestaría que no los tiene.
 */
export function pickerGroups({ viewer, skills, query = "", agent = null }: { viewer: Viewer; skills: readonly AiSkill[]; query?: string; agent?: AgentId | null }): PickerGroup[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  const hit = (...fields: string[]) => { const hay = norm(fields.join(" ")); return words.every((w) => hay.includes(w)); };
  const mine = visibleTemplates(viewer).filter((t) => !agent || t.agent === agent);
  const groups: PickerGroup[] = TEMPLATE_AREAS.map((area) => ({
    label: area,
    items: mine.filter((t) => t.area === area && hit(t.title, t.hint, t.prompt, area)).map((template) => ({ kind: "template" as const, template })),
  }));
  groups.push({ label: "Tus habilidades", items: skills.filter((s) => s.enabled && hit(s.name, s.description, s.command)).map((skill) => ({ kind: "skill" as const, skill })) });
  return groups.filter((g) => g.items.length > 0);
}

/** Dónde está el primer hueco «[…]» para dejarlo seleccionado. null = no hay nada que completar: se puede enviar. */
export function firstBlank(prompt: string): { start: number; end: number } | null {
  const m = /\[[^\]\n]+\]/.exec(prompt);
  return m ? { start: m.index, end: m.index + m[0].length } : null;
}
