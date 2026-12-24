import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/db";
import { auth } from "@/auth";
import { Prisma } from "@prisma/client";
import { addressesIn, snippetOf } from "@/src/lib/email-compose";
import { recipientLabel } from "@/src/lib/email-people";
import { hasPermission } from "@/src/lib/permissions";

export async function GET(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });
    }

    const currentOrganizationId = (session as any).currentOrganizationId;
    if (!currentOrganizationId) {
      return NextResponse.json({ error: "Falta la organización." }, { status: 400 });
    }

    const { searchParams } = new URL(req.url);
    const companyId = searchParams.get("companyId");
    const folder = searchParams.get("folder") || "inbox"; // inbox | sent | drafts | archived | spam
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(500, Math.max(1, parseInt(searchParams.get("limit") || "50", 10) || 50));
    const q = (searchParams.get("q") || "").trim().slice(0, 200);
    const skip = (page - 1) * limit;

    const where: any = { organizationId: currentOrganizationId };

    if (companyId) {
      // Verify company belongs to org
      const company = await prisma.company.findUnique({
        where: { id: companyId },
        select: { organizationId: true },
      });
      if (!company || company.organizationId !== currentOrganizationId) {
        return NextResponse.json({ error: "Esa cuenta ya no existe." }, { status: 404 });
      }
      where.companyId = companyId;
    }

    if (folder === "inbox") {
      where.type = "RECEIVED";
      where.isArchived = false;
      where.isSpam = false;
    } else if (folder === "sent") {
      where.type = "SENT";
      where.isArchived = false;
    } else if (folder === "drafts") {
      where.type = "DRAFT";
    } else if (folder === "archived") {
      where.type = { not: "DRAFT" };
      where.isArchived = true;
      where.isSpam = false;
    } else if (folder === "spam") {
      where.type = { not: "DRAFT" };
      where.isSpam = true;
    }

    // Busca en toda la carpeta, no solo en lo cargado: remitente, destinatarios, asunto y texto.
    if (q) {
      where.OR = ["subject", "fromName", "fromAddress", "toAddress", "ccAddress", "bodyText"].map((field) => ({ [field]: { contains: q } }));
    }

    const [emails, total] = await Promise.all([
      prisma.email.findMany({
        where,
        orderBy: { receivedAt: "desc" },
        skip,
        take: limit,
        select: {
          id: true,
          subject: true,
          fromAddress: true,
          fromName: true,
          toAddress: true,
          type: true,
          isRead: true,
          isArchived: true,
          isSpam: true,
          receivedAt: true,
          scheduledAt: true,
          messageId: true,
          companyId: true,
          company: { select: { id: true, name: true } },
          _count: { select: { attachments: true } },
        },
      }),
      prisma.email.count({ where }),
    ]);

    // Extracto: solo el principio del texto de cada correo, sin traer cuerpos enteros de la base.
    const heads = emails.length
      ? await prisma.$queryRaw<{ id: string; head: string | null }[]>`SELECT id, LEFT(bodyText, 600) AS head FROM Email WHERE id IN (${Prisma.join(emails.map((e) => e.id))})`
      : [];
    // En Enviados y Borradores importa a quién va: con permiso de Ventas, el nombre de su contacto.
    const outgoing = emails.filter((email) => email.type !== "RECEIVED");
    const recipients = [...new Set(outgoing.flatMap((email) => addressesIn(email.toAddress).slice(0, 1)))];
    const known = recipients.length > 0 && hasPermission(session.role, session.permissions, "crm")
      ? await prisma.contact.findMany({ where: { organizationId: currentOrganizationId, email: { in: recipients } }, orderBy: { updatedAt: "asc" }, select: { email: true, firstName: true, lastName: true } })
      : [];
    const names = new Map(known.map((c) => [c.email!.toLowerCase(), [c.firstName, c.lastName].filter(Boolean).join(" ")]));
    const headById = new Map(heads.map((row) => [row.id, row.head]));
    const rows = emails.map(({ messageId, _count, ...email }) => ({
      ...email,
      snippet: snippetOf(headById.get(email.id)),
      toLabel: email.type === "RECEIVED" ? null : recipientLabel(email.toAddress, names),
      attachmentCount: _count.attachments,
      // Programado y aún sin salir: el envío real es el que le pone messageId.
      isPending: email.type === "SENT" && email.scheduledAt !== null && messageId === null,
    }));

    return NextResponse.json({ emails: rows, total, page, limit }, { status: 200 });
  } catch (error: any) {
    console.error("GET /api/emails error:", error);
    return NextResponse.json({ error: "Algo falló en el servidor. Vuelve a intentarlo." }, { status: 500 });
  }
}
