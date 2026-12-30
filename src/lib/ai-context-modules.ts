import { prisma } from "@/src/lib/db";
import { aiDates } from "@/src/lib/ai-dates";
import { recordTerms, searchTerms } from "@/src/lib/ai-search-terms";
import { taskDayKey } from "@/src/lib/task-due";
import { visibleContactWhere } from "@/src/lib/visible-contacts";
import { hasPermission } from "@/src/lib/permissions";
import { modulePerPage, type Viewer } from "@/src/lib/assistant-datasets";
import { brandVoiceBlock, matchBrands } from "@/src/lib/ai-brand-match";
import { formatMoney, formatMoneyMap } from "@/src/lib/money-format";
import { insightsText, summarizeVideos } from "@/src/lib/video-insights";
import { KB_LIVE } from "@/src/lib/kb-live";

// Contexto de los módulos nuevos para el asistente: clientes, contenido, videos, docs y categorías del pipeline.
// Solo lectura y siempre de la organización activa. La bóveda NO se incluye: guarda secretos y la IA no debe verlos.

/** Fechas en la zona de la organización (ver ai-dates.ts). */
async function datesFor(orgId: string) {
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { timezone: true } });
  return aiDates(org?.timezone);
}
const clip = (text: string | null | undefined, max: number) => {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max)}…` : t;
};

/** Resumen de los módulos nuevos (se reutiliza unos segundos, no depende del mensaje). */
export async function buildModulesContext(orgId: string): Promise<string> {
  const dates = await datesFor(orgId);
  const today = dates.utcToday; // piezas y cobros guardan solo el día, a medianoche UTC
  const in14 = new Date(today.getTime() + 14 * 86_400_000);

  const [clients, contentClients, pendingByStatus, upcomingItems, lateItems, videoCount, recentVideos, topVideos, docCount, recentDocs, pipelines, projects, duePayments] = await Promise.all([
    prisma.client.findMany({
      where: { organizationId: orgId, isActive: true, listedInClients: true },
      orderBy: { name: "asc" },
      take: 25,
      select: { id: true, name: true, monthlyFee: true, currency: true, billingDay: true, contactName: true, email: true },
    }),
    prisma.contentClient.findMany({
      where: { organizationId: orgId, isActive: true },
      orderBy: { name: "asc" },
      take: 25,
      select: { id: true, name: true, kind: true, context: true, _count: { select: { items: true, videos: true } } },
    }),
    prisma.contentItem.groupBy({ by: ["publishStatus"], where: { organizationId: orgId }, _count: { _all: true } }),
    prisma.contentItem.findMany({
      where: { organizationId: orgId, date: { gte: today, lte: in14 }, publishStatus: { not: "subido" } },
      orderBy: { date: "asc" },
      take: 20,
      select: { id: true, date: true, type: true, title: true, publishStatus: true, client: { select: { name: true } } },
    }),
    prisma.contentItem.findMany({
      where: { organizationId: orgId, date: { lt: today }, publishStatus: { notIn: ["subido", "aprobado"] } },
      orderBy: { date: "desc" },
      take: 8,
      select: { id: true, date: true, type: true, title: true, publishStatus: true, client: { select: { name: true } } },
    }),
    prisma.video.count({ where: { organizationId: orgId } }),
    prisma.video.findMany({
      where: { organizationId: orgId },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      take: 6,
      select: { id: true, title: true, platform: true, views: true, leadsGenerated: true, hookType: true, publishedAt: true },
    }),
    prisma.video.findMany({
      where: { organizationId: orgId, views: { not: null } },
      orderBy: { views: "desc" },
      take: 3,
      select: { title: true, platform: true, views: true, hookType: true },
    }),
    prisma.kbPage.count({ where: { ...KB_LIVE, organizationId: orgId, isFolder: false } }),
    prisma.kbPage.findMany({
      where: { ...KB_LIVE, organizationId: orgId, isFolder: false },
      orderBy: { updatedAt: "desc" },
      take: 10,
      select: { id: true, title: true, updatedAt: true },
    }),
    prisma.pipeline.findMany({ where: { organizationId: orgId }, select: { name: true, _count: { select: { deals: true } } } }),
    prisma.project.findMany({
      where: { organizationId: orgId },
      orderBy: { updatedAt: "desc" },
      take: 20,
      select: { id: true, name: true, client: { select: { name: true } }, clientCompany: { select: { name: true } }, tasks: { where: { organizationId: orgId }, select: { isCompleted: true, dueDate: true } } },
    }),
    prisma.clientPayment.findMany({
      where: { organizationId: orgId, status: "PENDIENTE", dueDate: { lte: new Date(today.getTime() + 7 * 86_400_000) } },
      orderBy: { dueDate: "asc" },
      take: 15,
      select: { amount: true, currency: true, dueDate: true, client: { select: { id: true, name: true } } },
    }),
  ]);

  const mrr: Record<string, number> = {};
  for (const c of clients) mrr[c.currency] = (mrr[c.currency] ?? 0) + (c.monthlyFee || 0);
  const L: string[] = [];

  L.push("CLIENTES (cartera de la agencia)");
  L.push(`• Activos: ${clients.length}${clients.length === 25 ? " o más (se listan 25)" : ""} | Cuotas mensuales de los listados: ${formatMoneyMap(mrr)}`);
  for (const c of clients) L.push(`  - [id:${c.id}] ${c.name} | $${c.monthlyFee.toLocaleString("es-MX")} ${c.currency}/mes | cobra el día ${c.billingDay}${c.contactName ? ` | contacto: ${c.contactName}` : ""}`);

  if (duePayments.length) {
    L.push("• Cuotas pendientes, vencidas o que vencen en 7 días:");
    for (const p of duePayments) L.push(`  - ${p.client.name} [id:${p.client.id}] | ${formatMoney(p.amount, p.currency)} | ${p.dueDate && p.dueDate < today ? "venció" : "vence"} ${p.dueDate ? dates.calendarDay(p.dueDate) : ""}`);
  }

  L.push("", "PROYECTOS (avance)");
  if (!projects.length) L.push("• Sin proyectos");
  for (const p of projects) {
    const done = p.tasks.filter((t) => t.isCompleted).length;
    const late = p.tasks.filter((t) => !t.isCompleted && t.dueDate && dates.isOverdue(t.dueDate)).length;
    const who = p.client?.name ?? p.clientCompany?.name;
    L.push(`  - [id:${p.id}] ${p.name}${who ? ` | cliente: ${who}` : ""} | ${p.tasks.length ? `${done} de ${p.tasks.length} tareas hechas${late ? `, ${late} vencidas` : ""}` : "sin tareas"}`);
  }

  L.push("", "PIPELINE DE VENTAS: categorías (cada categoría es un pipeline)");
  for (const p of pipelines) L.push(`  - ${p.name}: ${p._count.deals} deals`);

  L.push("", "GESTIÓN DE CONTENIDO");
  L.push(`• Clientes/marcas de contenido: ${contentClients.length}`);
  for (const c of contentClients) L.push(`  - [id:${c.id}] ${c.name} (${c.kind}) | ${c._count.items} piezas, ${c._count.videos} videos${c.context ? ` | voz y contexto: ${clip(c.context, 140)}` : ""}`);
  L.push(`• Piezas por estado: ${pendingByStatus.map((g) => `${g.publishStatus} ${g._count._all}`).join(", ") || "ninguna"}`);
  L.push(`• Próximos 14 días (sin subir): ${upcomingItems.length}`);
  for (const i of upcomingItems) L.push(`  - [id:${i.id}] ${dates.calendarDay(i.date)} | ${i.type} | "${i.title}" | ${i.client.name} | ${i.publishStatus}`);
  if (lateItems.length) {
    L.push(`• Atrasadas (fecha pasada y sin aprobar/subir): ${lateItems.length}`);
    for (const i of lateItems) L.push(`  - [id:${i.id}] ${dates.calendarDay(i.date)} | ${i.type} | "${i.title}" | ${i.client.name} | ${i.publishStatus}`);
  }

  L.push("", "VIDEOS Y VIRALIDAD");
  L.push(`• Videos registrados: ${videoCount}`);
  for (const v of recentVideos) L.push(`  - [id:${v.id}] "${v.title}" | ${v.platform}${v.views != null ? ` | ${v.views.toLocaleString("es-MX")} vistas` : ""}${v.leadsGenerated != null ? ` | ${v.leadsGenerated} leads` : ""}${v.hookType ? ` | gancho: ${v.hookType}` : ""}`);
  if (topVideos.length) L.push(`• Más vistos: ${topVideos.map((v) => `"${v.title}" (${(v.views ?? 0).toLocaleString("es-MX")})`).join("; ")}`);

  L.push("", "DOCS (base de conocimiento)");
  L.push(`• Páginas: ${docCount}. Más recientes:`);
  for (const d of recentDocs) L.push(`  - [id:${d.id}] ${d.title} | editada ${dates.instantDay(d.updatedAt)}`);

  L.push("", "BÓVEDA: contiene credenciales cifradas; no tienes acceso a ellas. Si te las piden, indica que se consultan solo desde la Bóveda.");
  // Un nombre con saltos de línea no puede hacerse pasar por el encabezado de otra sección (se recortan por permiso).
  return L.map((line) => line.replace(/[\r\n]+/g, " ")).join("\n");
}

/** Si el mensaje nombra una marca o cliente de contenido: su voz completa, sus últimas piezas y sus videos con más vistas. */
export async function buildBrandContext(orgId: string, message: string): Promise<string> {
  const all = await prisma.contentClient.findMany({ where: { organizationId: orgId, isActive: true }, select: { id: true, name: true } });
  const brands = matchBrands(message, all);
  if (!brands.length) return "";

  const dates = await datesFor(orgId);
  const blocks = await Promise.all(
    brands.map(async (b) => {
      const [client, items, videos] = await Promise.all([
        prisma.contentClient.findFirst({ where: { id: b.id, organizationId: orgId }, select: { name: true, description: true, context: true } }),
        prisma.contentItem.findMany({
          where: { organizationId: orgId, clientId: b.id },
          orderBy: { date: "desc" },
          take: 5,
          select: { id: true, date: true, type: true, title: true, hook: true, publishStatus: true },
        }),
        prisma.video.findMany({
          where: { organizationId: orgId, contentClientId: b.id },
          orderBy: [{ views: "desc" }, { createdAt: "desc" }],
          take: 60,
          select: { title: true, platform: true, views: true, hook: true, hookType: true, format: true, leadsGenerated: true, durationSeconds: true },
        }),
      ]);
      if (!client) return "";
      const L = [brandVoiceBlock(client.name, client.context, client.description), `[id de la marca: ${b.id}]`];
      if (items.length) {
        L.push("Últimas piezas:");
        for (const i of items) L.push(`  - [id:${i.id}] ${dates.calendarDay(i.date)} | ${i.type} | "${i.title}" | ${i.publishStatus}${i.hook ? ` | gancho: ${clip(i.hook, 140)}` : ""}`);
      }
      if (videos.length) L.push(insightsText(client.name, summarizeVideos(videos)));
      return L.join("\n");
    }),
  );
  const text = blocks.filter(Boolean).join("\n\n");
  return text ? `\n\n=== MARCA MENCIONADA (escribe con su voz) ===\n${text}` : "";
}

/** Lo que el mensaje menciona: fragmentos de docs, piezas de contenido y videos que coinciden. Vacío si no hay coincidencias. */
export async function buildRelevantContext(orgId: string, userId: string, message: string, viewer: Viewer): Promise<string> {
  const terms = searchTerms(message);
  const can = (module: "crm" | "content" | "kb") => hasPermission(viewer.role, viewer.permissions, module);
  const records = can("crm") ? await buildRecordMatches(orgId, userId, recordTerms(message)) : "";
  if (!terms.length) return records;
  const like = (field: string) => terms.map((t) => ({ [field]: { contains: t } }));

  const [docs, items, videos] = await Promise.all([
    !can("kb") ? [] : prisma.kbPage.findMany({
      where: { ...KB_LIVE, organizationId: orgId, isFolder: false, OR: [...like("title"), ...like("content")] },
      orderBy: { updatedAt: "desc" },
      take: 3,
      select: { id: true, title: true, content: true },
    }),
    !can("content") ? [] : prisma.contentItem.findMany({
      where: { organizationId: orgId, OR: [...like("title"), ...like("hook"), ...like("caption")] },
      orderBy: { date: "desc" },
      take: 4,
      select: { id: true, date: true, type: true, title: true, hook: true, caption: true, publishStatus: true, client: { select: { name: true } } },
    }),
    !can("content") ? [] : prisma.video.findMany({
      where: { organizationId: orgId, OR: [...like("title"), ...like("hook"), ...like("notes")] },
      orderBy: { createdAt: "desc" },
      take: 3,
      select: { id: true, title: true, platform: true, hook: true, views: true, notes: true },
    }),
  ]);

  const dates = await datesFor(orgId);
  const L: string[] = [];
  if (docs.length) {
    L.push("DOCS RELACIONADOS CON LA PREGUNTA:");
    for (const d of docs) {
      const text = d.content ?? "";
      const at = Math.max(0, terms.map((t) => text.toLowerCase().indexOf(t)).find((i) => i >= 0) ?? 0);
      L.push(`  - [id:${d.id}] ${d.title}: ${clip(text.slice(Math.max(0, at - 80)), 500)}`);
    }
  }
  if (items.length) {
    L.push("PIEZAS DE CONTENIDO RELACIONADAS:");
    for (const i of items) L.push(`  - [id:${i.id}] ${dates.calendarDay(i.date)} | ${i.type} | "${i.title}" | ${i.client.name} | ${i.publishStatus}${i.hook ? ` | gancho: ${clip(i.hook, 160)}` : ""}${i.caption ? ` | caption: ${clip(i.caption, 200)}` : ""}`);
  }
  if (videos.length) {
    L.push("VIDEOS RELACIONADOS:");
    for (const v of videos) L.push(`  - [id:${v.id}] "${v.title}" | ${v.platform}${v.views != null ? ` | ${v.views.toLocaleString("es-MX")} vistas` : ""}${v.hook ? ` | gancho: ${clip(v.hook, 160)}` : ""}${v.notes ? ` | notas: ${clip(v.notes, 200)}` : ""}`);
  }
  return records + (L.length ? `\n\n=== COINCIDENCIAS EN EL CRM ===\n${L.join("\n")}` : "");
}

/**
 * Contactos, empresas, deals, proyectos, cotizaciones y tareas que el mensaje nombra. Sin esto solo se veían los últimos
 * 15 contactos y 20 deals: preguntar por alguien más antiguo daba «no lo encuentro».
 */
async function buildRecordMatches(orgId: string, userId: string, terms: string[]): Promise<string> {
  if (!terms.length) return "";
  const like = (...fields: string[]) => fields.flatMap((field) => terms.map((t) => ({ [field]: { contains: t } })));
  const [contacts, companies, deals, projects, quotes, tasks] = await Promise.all([
    prisma.contact.findMany({ where: { AND: [{ organizationId: orgId }, visibleContactWhere, { OR: like("firstName", "lastName", "email") }] }, orderBy: { updatedAt: "desc" }, take: 6, select: { id: true, firstName: true, lastName: true, email: true, phone: true, company: { select: { name: true } } } }),
    prisma.company.findMany({ where: { organizationId: orgId, OR: like("name") }, take: 4, select: { id: true, name: true, industry: true, _count: { select: { contacts: true, deals: true } } } }),
    prisma.deal.findMany({ where: { organizationId: orgId, OR: [...like("title"), ...terms.flatMap((t) => [{ contact: { is: { AND: [visibleContactWhere, { OR: [{ firstName: { contains: t } }, { lastName: { contains: t } }] }] } } }, { company: { is: { name: { contains: t } } } }])] }, orderBy: { updatedAt: "desc" }, take: 6, select: { id: true, title: true, value: true, currency: true, isArchived: true, followUpAt: true, updatedAt: true, stage: { select: { id: true, name: true } } } }),
    prisma.project.findMany({ where: { organizationId: orgId, OR: like("name") }, orderBy: { updatedAt: "desc" }, take: 4, select: { id: true, name: true, tasks: { where: { organizationId: orgId }, select: { isCompleted: true } } } }),
    prisma.quote.findMany({ where: { organizationId: orgId, OR: like("folio", "clientName", "clientCompany") }, orderBy: { createdAt: "desc" }, take: 5, select: { id: true, folio: true, status: true, clientName: true, total: true, currency: true } }),
    prisma.task.findMany({ where: { organizationId: orgId, assignedToId: userId, isCompleted: false, OR: like("title") }, take: 5, select: { id: true, title: true, dueDate: true } }),
  ]);
  const dates = await datesFor(orgId);
  const L: string[] = [];
  for (const c of contacts) L.push(`  - Contacto [id:${c.id}] ${`${c.firstName} ${c.lastName ?? ""}`.trim()} | ${c.email ?? "sin correo"}${c.phone ? ` | ${c.phone}` : ""}${c.company ? ` | ${c.company.name}` : ""}`);
  for (const c of companies) L.push(`  - Empresa [id:${c.id}] ${c.name}${c.industry ? ` | ${c.industry}` : ""} | ${c._count.contacts} contactos, ${c._count.deals} deals`);
  for (const d of deals) L.push(`  - Deal [id:${d.id}] "${d.title}" | ${formatMoney(d.value ?? 0, d.currency)} | ${d.stage.name} [stageId:${d.stage.id}]${d.isArchived ? " | archivado" : ""}${d.followUpAt ? ` | seguimiento ${dates.dueDay(d.followUpAt)}` : ""} | último cambio ${dates.instantDay(d.updatedAt)}`);
  for (const p of projects) L.push(`  - Proyecto [id:${p.id}] ${p.name} | ${p.tasks.filter((t) => t.isCompleted).length} de ${p.tasks.length} tareas hechas`);
  for (const q of quotes) L.push(`  - Cotización [id:${q.id}] ${q.folio} | ${q.status} | ${q.clientName} | ${formatMoney(q.total, q.currency)}`);
  for (const t of tasks) L.push(`  - Tarea [id:${t.id}] "${t.title}"${t.dueDate ? ` | vence ${dates.dueDay(t.dueDate)}` : ""}`);
  return L.length ? `\n\n=== REGISTROS QUE COINCIDEN CON EL MENSAJE ===\n${L.map((l) => l.replace(/[\r\n]+/g, " ")).join("\n")}` : "";
}

/** El registro abierto, solo si la persona puede abrir esa pantalla. */
export async function buildPermittedRecordContext(orgId: string, ref: PageRef, viewer: Viewer): Promise<string> {
  if (!ref || !hasPermission(viewer.role, viewer.permissions, modulePerPage(ref.page))) return "";
  return buildPageRecordContext(orgId, ref);
}

const NO_EMAIL = "SIN CORREO REGISTRADO (pídeselo a la persona; no lo inventes)";

type PageRef = { page: string; id?: string } | null | undefined;

/**
 * El contenido real del registro que la persona tiene abierto (cita con sus notas, doc, deal, marca o pieza), siempre de su
 * organización. Sin esto la IA solo sabría el título de la pantalla.
 */
export async function buildPageRecordContext(orgId: string, ref: PageRef): Promise<string> {
  // Correo: sin registro abierto, pero la IA necesita los borradores (con su id) y las empresas desde las que se guarda o envía.
  if (ref?.page === "email") {
    const [drafts, companies] = await Promise.all([
      prisma.email.findMany({ where: { organizationId: orgId, type: "DRAFT" }, orderBy: { updatedAt: "desc" }, take: 8, select: { id: true, subject: true, toAddress: true } }),
      prisma.company.findMany({ where: { organizationId: orgId }, take: 10, select: { id: true, name: true, smtpHost: true } }),
    ]);
    const out = [`CORREO: empresas [companyId]: ${companies.map((c) => `${c.name} [${c.id}]${c.smtpHost ? " (puede enviar)" : ""}`).join(" · ") || "ninguna"}`];
    out.push(drafts.length ? `BORRADORES [id]: ${drafts.map((d) => `"${d.subject}" para ${d.toAddress || "sin destinatario"} [${d.id}]`).join(" · ")}` : "BORRADORES: ninguno");
    return out.join("\n");
  }
  if (!ref?.id) return "";
  const id = ref.id;
  const dates = await datesFor(orgId);
  const L: string[] = [];

  if (ref.page === "appointment") {
    const a = await prisma.appointment.findFirst({
      where: { id, organizationId: orgId },
      select: {
        title: true, startTime: true, endTime: true, status: true, guestName: true, guestEmail: true, guestPhone: true, notes: true,
        appointmentType: { select: { name: true, location: true } },
        contact: { select: { id: true, firstName: true, lastName: true, email: true, phone: true } },
        deal: { select: { id: true, title: true } },
        // Las notas privadas de Granola no se piden: nunca llegan a la IA (private-notes-contract.test.ts).
        granolaNotes: { orderBy: { startedAt: "desc" }, take: 3, select: { source: true, title: true, summary: true, items: { select: { text: true } } } },
      },
    });
    if (!a) return "";
    // A quién se le escribe: el correo de la reserva o, si no hay, el del contacto vinculado. Si no hay ninguno, la IA debe pedirlo.
    const email = a.guestEmail?.trim() || a.contact?.email?.trim() || "";
    L.push(`CITA ABIERTA: ${a.title ?? a.appointmentType?.name ?? "Cita"} | ${dates.dateTime(a.startTime)} | ${a.status}${a.appointmentType?.location ? ` | lugar: ${a.appointmentType.location}` : ""}`);
    L.push(`Persona de la cita: ${a.contact ? `${a.contact.firstName} ${a.contact.lastName ?? ""}`.trim() : a.guestName}${a.contact ? ` [contactId:${a.contact.id}]` : ""}`);
    L.push(`Correo para escribirle: ${email || NO_EMAIL}${a.guestPhone || a.contact?.phone ? ` | teléfono: ${a.guestPhone || a.contact?.phone}` : ""}`);
    if (a.deal) L.push(`Deal relacionado: "${a.deal.title}" [id:${a.deal.id}]`);
    if (a.notes) L.push(`Descripción: ${clip(a.notes, 600)}`);
    if (!a.granolaNotes.length) L.push("Esta cita aún no tiene notas de reunión.");
    for (const n of a.granolaNotes) {
      L.push(`Nota (${n.source}${n.title ? `: ${n.title}` : ""}):`);
      if (n.summary) L.push(clip(n.summary, 2500));
      if (n.items.length) L.push(`Pasos detectados: ${n.items.map((i) => i.text).join(" · ")}`);
    }
  } else if (ref.page === "contact") {
    const c = await prisma.contact.findFirst({
      where: { id, organizationId: orgId },
      select: {
        firstName: true, lastName: true, email: true, phone: true, source: true,
        company: { select: { id: true, name: true } },
        deals: { orderBy: { createdAt: "desc" }, take: 5, select: { id: true, title: true, value: true, currency: true, stage: { select: { name: true } } } },
        tasks: { where: { isCompleted: false }, take: 5, select: { title: true, dueDate: true } },
        appointments: { orderBy: { startTime: "desc" }, take: 3, select: { id: true, title: true, startTime: true, status: true } },
      },
    });
    if (!c) return "";
    L.push(`CONTACTO ABIERTO [id:${id}]: ${c.firstName} ${c.lastName ?? ""}`.trim());
    L.push(`Correo para escribirle: ${c.email?.trim() || NO_EMAIL}${c.phone ? ` | teléfono: ${c.phone}` : ""}${c.company ? ` | empresa: ${c.company.name} [id:${c.company.id}]` : ""}${c.source ? ` | fuente: ${c.source}` : ""}`);
    if (c.deals.length) L.push(`Deals: ${c.deals.map((d) => `"${d.title}" [id:${d.id}] ${d.stage.name} $${(d.value ?? 0).toLocaleString("es-MX")} ${d.currency}`).join(" · ")}`);
    if (c.appointments.length) L.push(`Citas: ${c.appointments.map((x) => `${x.title ?? "Cita"} [id:${x.id}] ${dates.dateTime(x.startTime)} ${x.status}`).join(" · ")}`);
    if (c.tasks.length) L.push(`Tareas abiertas: ${c.tasks.map((t) => t.title + (t.dueDate ? ` (${dates.dueDay(t.dueDate)})` : "")).join(" · ")}`);
  } else if (ref.page === "company") {
    const c = await prisma.company.findFirst({
      where: { id, organizationId: orgId },
      select: {
        name: true, website: true, industry: true, smtpHost: true,
        contacts: { take: 10, select: { id: true, firstName: true, lastName: true, email: true } },
        deals: { orderBy: { createdAt: "desc" }, take: 5, select: { id: true, title: true, stage: { select: { name: true } } } },
      },
    });
    if (!c) return "";
    L.push(`EMPRESA ABIERTA [id:${id}]: ${c.name}${c.industry ? ` | ${c.industry}` : ""}${c.website ? ` | ${c.website}` : ""}${c.smtpHost ? " | con correo configurado (puede enviar)" : ""}`);
    if (c.contacts.length) L.push(`Contactos: ${c.contacts.map((p) => `${`${p.firstName} ${p.lastName ?? ""}`.trim()} [id:${p.id}] <${p.email ?? "sin correo"}>`).join(" · ")}`);
    if (c.deals.length) L.push(`Deals: ${c.deals.map((d) => `"${d.title}" [id:${d.id}] ${d.stage.name}`).join(" · ")}`);
  } else if (ref.page === "client") {
    const c = await prisma.client.findFirst({
      where: { id, organizationId: orgId },
      select: { name: true, monthlyFee: true, currency: true, billingDay: true, startDate: true, isActive: true, notes: true, contactName: true, email: true, phone: true },
    });
    if (!c) return "";
    L.push(`CLIENTE ABIERTO [id:${id}]: ${c.name} | $${c.monthlyFee.toLocaleString("es-MX")} ${c.currency}/mes | cobra el día ${c.billingDay} | desde ${dates.calendarDay(c.startDate)} | ${c.isActive ? "activo" : "inactivo"}`);
    L.push(`Correo para escribirle: ${c.email?.trim() || NO_EMAIL}${c.contactName ? ` | contacto: ${c.contactName}` : ""}${c.phone ? ` | teléfono: ${c.phone}` : ""}`);
    if (c.notes) L.push(`Notas: ${clip(c.notes, 1200)}`);
  } else if (ref.page === "quote") {
    // El id de la cotización puede ser su id o su folio (la pantalla solo conoce el folio).
    const q = await prisma.quote.findFirst({
      where: { organizationId: orgId, OR: [{ id }, { folio: id }] },
      select: {
        id: true, folio: true, status: true, clientName: true, clientCompany: true, clientEmail: true, clientPhone: true, currency: true, taxRate: true, total: true, validUntil: true, notes: true,
        items: { orderBy: { order: "asc" }, select: { description: true, quantity: true, unitPrice: true } },
        deal: { select: { id: true, title: true } },
      },
    });
    if (!q) return "";
    L.push(`COTIZACIÓN ABIERTA [id:${q.id}] ${q.folio}: ${q.status} | cliente ${q.clientName}${q.clientCompany ? ` (${q.clientCompany})` : ""} | total ${q.total.toLocaleString("es-MX")} ${q.currency} (IVA ${q.taxRate}%)${q.validUntil ? ` | válida hasta ${dates.dueDay(q.validUntil)}` : ""}`);
    L.push(`Correo para escribirle: ${q.clientEmail?.trim() || NO_EMAIL}${q.clientPhone ? ` | teléfono: ${q.clientPhone}` : ""}${q.deal ? ` | deal: "${q.deal.title}" [id:${q.deal.id}]` : ""}`);
    if (q.items.length) L.push(`Conceptos: ${q.items.map((i) => `${i.description} x${i.quantity} @ ${i.unitPrice}`).join(" · ")}`);
    if (q.notes) L.push(`Notas: ${clip(q.notes, 600)}`);
  } else if (ref.page === "project") {
    const p = await prisma.project.findFirst({
      where: { id, organizationId: orgId },
      select: {
        name: true, description: true,
        contact: { select: { id: true, firstName: true, lastName: true, email: true } },
        clientCompany: { select: { id: true, name: true } },
        deal: { select: { id: true, title: true } },
        tasks: { where: { isCompleted: false }, take: 8, select: { id: true, title: true, dueDate: true } },
      },
    });
    if (!p) return "";
    L.push(`PROYECTO ABIERTO [id:${id}]: ${p.name}`);
    if (p.description) L.push(`Descripción: ${clip(p.description, 800)}`);
    if (p.contact) L.push(`Contacto: ${`${p.contact.firstName} ${p.contact.lastName ?? ""}`.trim()} [id:${p.contact.id}] | Correo para escribirle: ${p.contact.email?.trim() || NO_EMAIL}`);
    if (p.clientCompany) L.push(`Empresa: ${p.clientCompany.name} [id:${p.clientCompany.id}]`);
    if (p.deal) L.push(`Deal: "${p.deal.title}" [id:${p.deal.id}]`);
    if (p.tasks.length) L.push(`Tareas abiertas: ${p.tasks.map((t) => `${t.title} [id:${t.id}]`).join(" · ")}`);
  } else if (ref.page === "task") {
    const t = await prisma.task.findFirst({
      where: { id, organizationId: orgId },
      select: { title: true, description: true, dueDate: true, isCompleted: true, contact: { select: { id: true, firstName: true, lastName: true, email: true } }, deal: { select: { id: true, title: true } } },
    });
    if (!t) return "";
    L.push(`TAREA ABIERTA [id:${id}]: "${t.title}" | ${t.isCompleted ? "completada" : "pendiente"}${t.dueDate ? ` | vence ${dates.dueDay(t.dueDate)}` : ""}`);
    if (t.description) L.push(`Descripción: ${clip(t.description, 800)}`);
    if (t.contact) L.push(`Contacto: ${`${t.contact.firstName} ${t.contact.lastName ?? ""}`.trim()} [id:${t.contact.id}] | Correo para escribirle: ${t.contact.email?.trim() || NO_EMAIL}`);
    if (t.deal) L.push(`Deal: "${t.deal.title}" [id:${t.deal.id}]`);
  } else if (ref.page === "kb") {
    const d = await prisma.kbPage.findFirst({ where: { ...KB_LIVE, id, organizationId: orgId }, select: { title: true, isFolder: true, content: true } });
    if (!d) return "";
    L.push(`DOC ABIERTO [id:${id}]: ${d.title}${d.isFolder ? " (carpeta)" : ""}`);
    if (d.content) L.push(clip(d.content, 6000));
  } else if (ref.page === "deal") {
    const d = await prisma.deal.findFirst({
      where: { id, organizationId: orgId },
      select: {
        title: true, value: true, currency: true, notes: true, followUpAt: true, source: true,
        stage: { select: { name: true, isWon: true, isLost: true } },
        pipeline: { select: { name: true } },
        contact: { select: { firstName: true, lastName: true, email: true } },
        company: { select: { name: true } },
        tasks: { where: { isCompleted: false }, take: 5, select: { title: true } },
      },
    });
    if (!d) return "";
    L.push(`DEAL ABIERTO [id:${id}]: "${d.title}" | ${d.pipeline?.name ?? ""} → ${d.stage.name}${d.stage.isWon ? " (GANADO)" : d.stage.isLost ? " (PERDIDO)" : ""} | $${(d.value ?? 0).toLocaleString("es-MX")} ${d.currency}${d.source ? ` | fuente ${d.source}` : ""}${d.followUpAt ? ` | seguimiento ${dates.dueDay(d.followUpAt)}` : ""}`);
    if (d.contact) L.push(`Contacto: ${d.contact.firstName} ${d.contact.lastName ?? ""}${d.company ? ` · ${d.company.name}` : ""} | Correo para escribirle: ${d.contact.email?.trim() || NO_EMAIL}`);
    if (d.notes) L.push(`Notas: ${clip(d.notes, 1500)}`);
    if (d.tasks.length) L.push(`Tareas abiertas: ${d.tasks.map((t) => t.title).join(" · ")}`);
  } else if (ref.page === "content_client") {
    return buildBrandContext(orgId, (await prisma.contentClient.findFirst({ where: { id, organizationId: orgId }, select: { name: true } }))?.name ?? "");
  } else if (ref.page === "content_item") {
    const i = await prisma.contentItem.findFirst({
      where: { id, organizationId: orgId },
      select: { title: true, type: true, date: true, publishStatus: true, hook: true, script: true, caption: true, cta: true, note: true, client: { select: { id: true, name: true, context: true } } },
    });
    if (!i) return "";
    L.push(`PIEZA ABIERTA [id:${id}]: "${i.title}" | ${i.type} | ${dates.calendarDay(i.date)} | ${i.publishStatus} | marca ${i.client.name}`);
    for (const [label, v] of [["Gancho", i.hook], ["Guion", i.script], ["Caption", i.caption], ["CTA", i.cta], ["Nota interna", i.note]] as const) if (v) L.push(`${label}: ${clip(v, 1800)}`);
    L.push(brandVoiceBlock(i.client.name, i.client.context, null));
  }

  return L.length ? `\n\n=== REGISTRO QUE LA PERSONA TIENE ABIERTO ===\n${L.join("\n")}` : "";
}


/** Cotizaciones recientes y empresas (con su id) para que la IA pueda editarlas, enviarlas o escribir desde la cuenta correcta. */
export async function buildSalesDocsContext(orgId: string): Promise<string> {
  const [quotes, unlinkedPaid, companies] = await Promise.all([
    prisma.quote.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: "desc" },
      take: 15,
      select: { id: true, folio: true, status: true, clientName: true, clientEmail: true, total: true, currency: true, acceptedAt: true, paidAt: true, depositPaidAt: true, finalPaidAt: true, deal: { select: { id: true, title: true } } },
    }),
    // Cotizaciones ya pagadas sin deal: no están en el historial de ventas hasta que se conecten con un deal.
    prisma.quote.findMany({
      where: { organizationId: orgId, status: "PAGADA", dealId: null },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, folio: true, clientName: true, total: true, currency: true, acceptedAt: true, paidAt: true },
    }),
    prisma.company.findMany({
      where: { organizationId: orgId },
      orderBy: { name: "asc" },
      take: 20,
      select: { id: true, name: true, smtpHost: true },
    }),
  ]);
  const dates = await datesFor(orgId);
  const L: string[] = ["=== COTIZACIONES Y EMPRESAS ==="];
  L.push(quotes.length ? "Cotizaciones recientes:" : "Aún no hay cotizaciones.");
  const day = (d: Date | null) => (d ? taskDayKey(d, dates.timeZone) : null);
  for (const q of quotes) {
    const dates = [q.acceptedAt && `aceptada ${day(q.acceptedAt)}`, q.depositPaidAt && `anticipo ${day(q.depositPaidAt)}`, q.finalPaidAt && `pago final ${day(q.finalPaidAt)}`, !q.depositPaidAt && !q.finalPaidAt && q.paidAt && `pagada ${day(q.paidAt)}`].filter(Boolean).join(", ");
    L.push(`  - [id:${q.id}] ${q.folio} | ${q.status} | ${q.clientName} <${q.clientEmail ?? "sin correo"}> | ${q.total} ${q.currency} | ${q.deal ? `deal: "${q.deal.title}" [id:${q.deal.id}]` : "sin deal"}${dates ? ` | ${dates}` : ""}`);
  }
  if (unlinkedPaid.length) {
    L.push("Cotizaciones PAGADAS sin deal (no aparecen en el historial de ventas; sugiere conectarlas con un deal, existente o nuevo):");
    for (const q of unlinkedPaid) L.push(`  - [id:${q.id}] ${q.folio} | ${q.clientName} | ${q.total} ${q.currency} | aceptada ${day(q.acceptedAt) ?? "—"}, pagada ${day(q.paidAt) ?? "—"}`);
  }
  if (companies.length) {
    L.push("Empresas (para enviar correos usa el companyId de una con correo configurado):");
    for (const c of companies) L.push(`  - [id:${c.id}] ${c.name}${c.smtpHost ? " | con correo configurado" : ""}`);
  }
  return L.join("\n");
}
