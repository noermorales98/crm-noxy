// Búsqueda global del CRM. Recibe la base como argumento: así las pruebas comprueban, con una simulada, que cada
// consulta lleva la organización y que un módulo sin permiso ni siquiera se consulta.
import type { PrismaClient } from "@prisma/client";
import { AGENTS, agentById, storedAgentId } from "./ai-agents.ts";
import { dealArchiveFilter } from "./deal-filters.ts";
import { markdownContentSnippet } from "./kb-search-snippet.ts";
import { NOTIFY_FALLBACK_TZ } from "./notify-time.ts";
import { hasPermission, type ModulePermissions, type PermissionModule, type RoleName } from "./permissions.ts";
import { SEARCH_MAX, SEARCH_MIN, type HitType, type SearchHit, type SearchResponse } from "./search-types.ts";
import { dealSearchSubtitle, quoteSearchSubtitle } from "./search-subtitles.ts";
import { foldText } from "./vault-ui.ts";
import { visibleContactWhere } from "./visible-contacts.ts";
import { KB_LIVE } from "./kb-live.ts";

/** Módulo que hace falta para ver cada tipo. La Bóveda no está: sus clientes y accesos no se buscan aquí. */
export const HIT_PERMISSION: Record<HitType, PermissionModule> = {
  contact: "crm",
  company: "crm",
  deal: "crm",
  project: "crm",
  task: "crm",
  appointment: "crm",
  quote: "crm",
  form: "crm",
  subscription: "crm",
  email: "mail",
  kb: "kb",
  contentClient: "content",
  chat: "assistant",
};

const PER_TYPE = 5;
/** Se piden más de los que se enseñan para poder poner delante los que empiezan por lo escrito. */
const POOL = 12;
const MAX_WORDS = 6;
/** El texto de los mensajes se mira desde 3 letras: con menos coincide casi todo. */
const CHAT_TEXT_MIN = 3;
/** Más que del resto: es el único sitio donde se buscan los chats. */
const CHATS = 10;

export type SearchDb = Pick<PrismaClient, "contact" | "company" | "deal" | "project" | "task" | "appointment" | "quote" | "form" | "email" | "kbPage" | "contentClient" | "client" | "aiConversation">;

export type SearchScope = {
  organizationId: string;
  /** Quien busca. Los chats del asistente son privados: sin este dato no se consultan. */
  userId?: string | null;
  role: RoleName | null | undefined;
  permissions: Partial<ModulePermissions> | null | undefined;
  includeArchived?: boolean;
};

export function searchableTypes(role: SearchScope["role"], permissions: SearchScope["permissions"]): HitType[] {
  return (Object.keys(HIT_PERMISSION) as HitType[]).filter((type) => hasPermission(role, permissions, HIT_PERMISSION[type]));
}

export const searchWords = (q: string) => q.trim().slice(0, SEARCH_MAX).split(/\s+/).filter(Boolean).slice(0, MAX_WORDS);

/** Cada palabra aparece en alguno de los campos: «ana acme» encuentra a Ana, de Acme. */
const everyWord = (words: string[], fields: (word: string) => object[]) => ({ AND: words.map((word) => ({ OR: fields(word) })) });
const has = (word: string) => ({ contains: word });

/** Primero lo que se llama justo así, luego lo que empieza por lo escrito y luego el resto, en su orden. */
function best(hits: SearchHit[], q: string, limit = PER_TYPE): SearchHit[] {
  const needle = foldText(q);
  const score = (hit: SearchHit) => {
    const title = foldText(hit.title);
    return title === needle ? 0 : title.startsWith(needle) ? 1 : title.includes(needle) ? 2 : 3;
  };
  return hits
    .map((hit) => ({ hit, score: score(hit) }))
    .sort((a, b) => a.score - b.score)
    .slice(0, limit)
    .map(({ hit }) => hit);
}

const optional = (text: string | null | undefined) => text?.trim() || undefined;
const join = (...parts: (string | null | undefined)[]) => optional(parts.filter((part) => part?.trim()).join(" · "));
const day = (date: Date, timeZone: string) => {
  try {
    return new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone }).format(date);
  } catch {
    return new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric" }).format(date);
  }
};
const chatDay = (date: Date) => new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric", timeZone: NOTIFY_FALLBACK_TZ }).format(date);
const mailBox = (mail: { type: string; isArchived: boolean }) => (mail.type === "DRAFT" ? "drafts" : mail.isArchived ? "archived" : mail.type === "SENT" ? "sent" : "inbox");

/** Una consulta por tipo; todas llevan la organización y devuelven solo lo que se pinta. */
function sources(db: SearchDb, scope: SearchScope, words: string[], q: string): Record<HitType, () => Promise<SearchHit[]>> {
  const { organizationId, userId } = scope;
  return {
    contact: async () =>
      (
        await db.contact.findMany({
          where: { organizationId, AND: [visibleContactWhere, everyWord(words, (w) => [{ firstName: has(w) }, { lastName: has(w) }, { email: has(w) }, { phone: has(w) }, { company: { is: { name: has(w) } } }])] },
          orderBy: { updatedAt: "desc" },
          take: POOL,
          select: { id: true, firstName: true, lastName: true, email: true, phone: true, company: { select: { name: true } } },
        })
      ).map((c) => ({ id: c.id, type: "contact", title: `${c.firstName} ${c.lastName ?? ""}`.trim(), subtitle: join(c.company?.name, c.email ?? c.phone), href: `/contacts/${c.id}`, email: optional(c.email), phone: optional(c.phone) })),
    company: async () =>
      (
        await db.company.findMany({
          where: { organizationId, ...everyWord(words, (w) => [{ name: has(w) }, { industry: has(w) }]) },
          orderBy: { updatedAt: "desc" },
          take: POOL,
          select: { id: true, name: true, industry: true },
        })
      ).map((c) => ({ id: c.id, type: "company", title: c.name, subtitle: optional(c.industry), href: `/companies/${c.id}` })),
    deal: async () =>
      (
        await db.deal.findMany({
          // También por el motivo de pérdida: «caro» o «sin respuesta» encuentran los deals perdidos por eso.
          where: { organizationId, ...dealArchiveFilter(scope.includeArchived), ...everyWord(words, (w) => [{ title: has(w) }, { lostReason: has(w) }]) },
          orderBy: { updatedAt: "desc" },
          take: POOL,
          select: { id: true, title: true, value: true, currency: true, isArchived: true, lostReason: true, stage: { select: { name: true, isWon: true, isLost: true } }, quotes: { select: { status: true } } },
        })
      ).map((d) => ({ id: d.id, type: "deal", title: d.title, subtitle: dealSearchSubtitle(d), href: `/pipeline/${d.id}` })),
    project: async () =>
      (
        await db.project.findMany({
          where: { organizationId, ...everyWord(words, (w) => [{ name: has(w) }, { description: has(w) }]) },
          orderBy: { updatedAt: "desc" },
          take: POOL,
          select: { id: true, name: true, clientCompany: { select: { name: true } } },
        })
      ).map((p) => ({ id: p.id, type: "project", title: p.name, subtitle: optional(p.clientCompany?.name), href: `/projects/${p.id}` })),
    task: async () =>
      (
        await db.task.findMany({
          where: { organizationId, ...everyWord(words, (w) => [{ title: has(w) }, { description: has(w) }]) },
          orderBy: [{ isCompleted: "asc" }, { updatedAt: "desc" }],
          take: POOL,
          select: { id: true, title: true, isCompleted: true, project: { select: { name: true } } },
        })
      ).map((t) => ({ id: t.id, type: "task", title: t.title, subtitle: join(t.isCompleted ? "Completada" : "Pendiente", t.project?.name), href: `/tasks?task=${encodeURIComponent(t.id)}` })),
    appointment: async () =>
      (
        await db.appointment.findMany({
          where: { organizationId, ...everyWord(words, (w) => [{ title: has(w) }, { guestName: has(w) }, { guestEmail: has(w) }]) },
          orderBy: { startTime: "desc" },
          take: POOL,
          select: { id: true, title: true, guestName: true, startTime: true, timezone: true, status: true },
        })
      ).map((a) => ({ id: a.id, type: "appointment", title: optional(a.title) ?? a.guestName, subtitle: join(day(a.startTime, a.timezone), a.status === "CANCELLED" ? "Cancelada" : null), href: `/appointments/${a.id}` })),
    quote: async () =>
      (
        await db.quote.findMany({
          where: { organizationId, ...everyWord(words, (w) => [{ folio: has(w) }, { clientName: has(w) }, { clientCompany: has(w) }]) },
          orderBy: { createdAt: "desc" },
          take: POOL,
          select: { id: true, folio: true, status: true, clientName: true, total: true, currency: true, deal: { select: { title: true } } },
        })
      ).map((quote) => ({ id: quote.id, type: "quote", title: `${quote.folio} · ${quote.clientName}`, subtitle: quoteSearchSubtitle(quote), href: `/cotizaciones/${encodeURIComponent(quote.folio)}` })),
    form: async () =>
      (
        await db.form.findMany({
          where: { organizationId, ...everyWord(words, (w) => [{ name: has(w) }, { description: has(w) }]) },
          orderBy: { updatedAt: "desc" },
          take: POOL,
          select: { id: true, name: true, description: true },
        })
      ).map((f) => ({ id: f.id, type: "form", title: f.name, subtitle: optional(f.description?.slice(0, 80)), href: `/forms/${f.id}` })),
    // Suscripciones: solo el nombre, y solo los clientes que salen en esa pantalla (no los que viven en la Bóveda).
    subscription: async () =>
      (
        await db.client.findMany({
          where: { organizationId, listedInClients: true, ...everyWord(words, (w) => [{ name: has(w) }]) },
          orderBy: { updatedAt: "desc" },
          take: POOL,
          select: { id: true, name: true, isActive: true },
        })
      ).map((c) => ({ id: c.id, type: "subscription", title: c.name, subtitle: c.isActive ? "Suscripción activa" : "Suscripción en pausa", href: "/pipeline/clientes" })),
    email: async () =>
      (
        await db.email.findMany({
          where: { organizationId, isSpam: false, ...everyWord(words, (w) => [{ subject: has(w) }, { fromName: has(w) }, { fromAddress: has(w) }, { toAddress: has(w) }]) },
          orderBy: { receivedAt: "desc" },
          take: PER_TYPE,
          select: { id: true, subject: true, fromName: true, fromAddress: true, toAddress: true, type: true, isArchived: true },
        })
      ).map((m) => ({ id: m.id, type: "email", title: optional(m.subject) ?? "(sin asunto)", subtitle: m.type === "RECEIVED" ? `De ${m.fromName || m.fromAddress}` : `Para ${m.toAddress}`, href: `/emails?box=${mailBox(m)}&correo=${encodeURIComponent(m.id)}` })),
    kb: async () =>
      (
        await db.kbPage.findMany({
          where: { ...KB_LIVE, organizationId, ...everyWord(words, (w) => [{ title: has(w) }, { content: has(w) }]) },
          orderBy: { updatedAt: "desc" },
          take: PER_TYPE + 1,
          select: { id: true, title: true, isFolder: true, content: true, parent: { select: { title: true } } },
        })
      ).map((p) => {
        // Dónde está la página; el trozo de texto va detrás, solo si es ahí donde se encontró.
        const location = p.parent ? p.parent.title || "Sin título" : "Inicio de Docs";
        return { id: p.id, type: "kb", title: p.title || "Sin título", subtitle: join(p.isFolder ? `Carpeta en ${location}` : location, p.isFolder ? null : markdownContentSnippet(p.content, q)), href: `/kb/${p.id}` };
      }),
    contentClient: async () =>
      (
        await db.contentClient.findMany({
          where: { organizationId, ...everyWord(words, (w) => [{ name: has(w) }]) },
          orderBy: { updatedAt: "desc" },
          take: POOL,
          select: { id: true, name: true, isActive: true },
        })
      ).map((c) => ({ id: c.id, type: "contentClient", title: c.name, subtitle: c.isActive ? "Calendario de contenido" : "Calendario en pausa", href: `/contenido/${c.id}` })),
    // Chats propios, nunca los de otra persona: por nombre o agente (cada palabra) o por lo que dicen sus mensajes (tal cual).
    chat: async () => {
      if (!userId) return [];
      const byName = everyWord(words, (w) => [{ title: has(w) }, { agentId: { in: AGENTS.filter((agent) => foldText(`${agent.nombre} ${agent.tarea}`).includes(foldText(w))).map((agent) => agent.id) } }]);
      const find = (match: object, take: number) =>
        db.aiConversation.findMany({
          where: { organizationId, userId, AND: [{ messages: { some: {} } }, match] },
          orderBy: { updatedAt: "desc" },
          take,
          select: { id: true, title: true, agentId: true, updatedAt: true },
        });
      // Primero por nombre: en una sola consulta, los que solo lo mencionan, si son más recientes, dejarían fuera al que se llama así.
      const named = await find(byName, POOL);
      const room = CHATS - named.length;
      const mentioned = room > 0 && q.length >= CHAT_TEXT_MIN ? await find({ id: { notIn: named.map((c) => c.id) }, messages: { some: { content: has(q) } } }, room) : [];
      const chats = [...named, ...mentioned];
      return chats.map((c) => {
        const agent = agentById(storedAgentId(c));
        const name = foldText(`${c.title} ${agent ? `${agent.nombre} ${agent.tarea}` : ""}`);
        const inMessages = !words.every((word) => name.includes(foldText(word)));
        return { id: c.id, type: "chat", title: c.title.replace(/^⏰\s*/u, ""), subtitle: join(agent && `${agent.nombre}, ${agent.tarea}`, chatDay(c.updatedAt), inMessages ? "Lo dice en los mensajes" : null), href: `/assistant/${c.id}` };
      });
    },
  };
}

/** Busca en lo que la persona puede ver. Si un tipo falla, los demás salen igual y se dice cuál faltó; si fallan todos, lanza. */
export async function searchCrm(db: SearchDb, scope: SearchScope, rawQuery: string): Promise<SearchResponse> {
  const q = rawQuery.trim().slice(0, SEARCH_MAX);
  const words = searchWords(q);
  if (!scope.organizationId || q.length < SEARCH_MIN || words.length === 0) return { hits: [], failed: [] };

  const types = searchableTypes(scope.role, scope.permissions).filter((type) => type !== "chat" || Boolean(scope.userId));
  const run = sources(db, scope, words, q);
  const settled = await Promise.allSettled(types.map((type) => run[type]()));
  const rejected = settled.filter((result): result is PromiseRejectedResult => result.status === "rejected");
  if (types.length > 0 && rejected.length === types.length) throw rejected[0].reason;

  const hits: SearchHit[] = [];
  const failed: HitType[] = [];
  settled.forEach((result, index) => {
    const type = types[index];
    if (result.status === "rejected") {
      console.error(`Búsqueda: falló ${type}`, result.reason);
      failed.push(type);
      return;
    }
    hits.push(...best(result.value, q, type === "chat" ? CHATS : PER_TYPE));
    if (type === "kb" && result.value.length > PER_TYPE) {
      hits.push({ id: "kb-all", type: "kb", title: `Ver todo lo de «${q}» en Docs`, subtitle: "Abre la búsqueda de Docs", href: `/kb?q=${encodeURIComponent(q)}` });
    }
  });
  return { hits, failed };
}
