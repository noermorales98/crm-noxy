import { prisma } from "@/src/lib/db";
import { keepSections } from "@/src/lib/ai-agents";
import { aiDates } from "@/src/lib/ai-dates";
import { buildCrmContext } from "@/src/lib/ai-context";
import { buildModulesContext, buildSalesDocsContext } from "@/src/lib/ai-context-modules";
import { loadFigures } from "@/src/lib/assistant-dataset-loader";
import { sectionsFor, type DatasetId, type Viewer } from "@/src/lib/assistant-datasets";
import { hasPermission, isRoleName, normalizePermissions } from "@/src/lib/permissions";

export type AssistantContext = { summary: string; figures: { id: DatasetId; line: string }[] };

const TTL_MS = 60_000;
const cache = new Map<string, { at: number; value: AssistantContext }>();

export async function orgTimeZone(orgId: string): Promise<string> {
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { timezone: true } });
  return org?.timezone || "America/Cancun";
}

const optional = (name: string, work: Promise<string>) => work.catch((err) => { console.error(`[asistente] contexto de ${name}:`, err); return ""; });

/**
 * Lo que el asistente sabe del CRM, recortado a los módulos que la persona puede abrir. Lo que no puede ver ni se consulta
 * (ventas, contactos, cotizaciones) o se quita antes de llegar al modelo (contenido, docs).
 */
export async function buildAssistantContext(userId: string, orgId: string, viewer: Viewer, now = new Date()): Promise<AssistantContext> {
  const sections = sectionsFor(viewer);
  // Los permisos van en la llave: si se los quitan a alguien, la respuesta guardada con los de antes no se reutiliza.
  const key = `${userId}:${orgId}:${[...sections].sort().join(",")}`;
  const hit = cache.get(key);
  if (hit && now.getTime() - hit.at < TTL_MS) return hit.value;

  const crm = hasPermission(viewer.role, viewer.permissions, "crm");
  const timeZone = await orgTimeZone(orgId);
  const [base, modules, sales, figures] = await Promise.all([
    crm
      ? buildCrmContext(userId, orgId)
      : `Eres el asistente de IA del CRM Noxy. Responde siempre en español, de forma concisa.\n\nFECHA Y HORA ACTUAL: ${aiDates(timeZone, now).dateTime(now)} (hora de ${timeZone})\n\nEsta persona no tiene acceso a contactos, ventas, tareas, citas ni proyectos. Si pregunta por ellos, dile que pida el permiso a quien administra su equipo.`,
    sections.size ? optional("módulos", buildModulesContext(orgId)) : "",
    crm ? optional("cotizaciones", buildSalesDocsContext(orgId)) : "",
    loadFigures(prisma, { orgId, userId, timeZone, now }, viewer).catch(() => []),
  ]);
  const value = { summary: [base, keepSections(modules, sections), sales].filter(Boolean).join("\n\n"), figures };
  cache.set(key, { at: now.getTime(), value });
  if (cache.size > 200) cache.delete(cache.keys().next().value as string);
  return value;
}

/** Rol y permisos de alguien fuera de una sesión (programaciones). null si ya no es de la organización. */
export async function viewerOf(userId: string, orgId: string): Promise<Viewer | null> {
  const member = await prisma.organizationMember.findUnique({ where: { userId_organizationId: { userId, organizationId: orgId } }, select: { role: true, permissions: true } });
  if (!member) return null;
  const role = isRoleName(member.role) ? member.role : "MEMBER";
  return { role, permissions: normalizePermissions(member.permissions, role) };
}
