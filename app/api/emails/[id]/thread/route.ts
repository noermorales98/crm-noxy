import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/db";
import { auth } from "@/auth";
import { addressesIn, snippetOf, threadSubject } from "@/src/lib/email-compose";

const MAX = 20;

/** Los demás correos de esta conversación: misma cuenta, mismo asunto (sin «Re:») y alguna persona en común. */
export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });
    const organizationId = session.currentOrganizationId;
    if (!organizationId) return NextResponse.json({ error: "Falta la organización." }, { status: 400 });

    const { id } = await context.params;
    const email = await prisma.email.findFirst({
      where: { id, organizationId },
      select: { subject: true, fromAddress: true, toAddress: true, ccAddress: true, companyId: true, company: { select: { smtpFromEmail: true, smtpUser: true, imapUser: true } } },
    });
    if (!email) return NextResponse.json({ error: "Este correo ya no existe." }, { status: 404 });

    const subject = threadSubject(email.subject);
    // La cuenta propia sale en todos los correos: no sirve para saber que dos son de la misma conversación.
    const own = new Set([email.company.smtpFromEmail, email.company.smtpUser, email.company.imapUser].flatMap((address) => addressesIn(address)));
    const others = (item: { fromAddress: string; toAddress: string; ccAddress: string | null }) =>
      addressesIn(`${item.fromAddress},${item.toAddress},${item.ccAddress ?? ""}`).filter((address) => !own.has(address));
    const people = new Set(others(email));
    if (!subject || subject === "(sin asunto)" || people.size === 0) return NextResponse.json({ emails: [] });

    const candidates = await prisma.email.findMany({
      where: { organizationId, companyId: email.companyId, id: { not: id }, type: { not: "DRAFT" }, isSpam: false, subject: { contains: subject.slice(0, 120) } },
      orderBy: { receivedAt: "desc" },
      take: 100,
      select: { id: true, subject: true, fromAddress: true, fromName: true, toAddress: true, ccAddress: true, type: true, isRead: true, isArchived: true, isSpam: true, receivedAt: true, scheduledAt: true, messageId: true },
    });
    const thread = candidates
      // Lo programado que aún no sale no es parte de lo ya hablado.
      .filter((item) => !(item.type === "SENT" && item.scheduledAt && !item.messageId))
      .filter((item) => threadSubject(item.subject) === subject && others(item).some((address) => people.has(address)))
      .slice(0, MAX);
    const bodies = thread.length ? await prisma.email.findMany({ where: { id: { in: thread.map((item) => item.id) } }, select: { id: true, bodyText: true } }) : [];
    const textById = new Map(bodies.map((body) => [body.id, body.bodyText?.slice(0, 600)]));

    return NextResponse.json({
      emails: thread.map(({ id, type, fromName, fromAddress, isRead, isArchived, isSpam, receivedAt }) => ({ id, type, fromName, fromAddress, isRead, isArchived, isSpam, receivedAt, snippet: snippetOf(textById.get(id)) })),
    });
  } catch (error) {
    console.error("GET /api/emails/[id]/thread error:", error);
    return NextResponse.json({ error: "No se pudo buscar el resto de la conversación." }, { status: 500 });
  }
}
