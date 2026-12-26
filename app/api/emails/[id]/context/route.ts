import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/db";
import { contactCompany, withCompanyName } from "@/src/lib/contact-company";
import { auth } from "@/auth";
import { hasPermission } from "@/src/lib/permissions";
import { addressesIn } from "@/src/lib/email-compose";
import { isAutomatedSender } from "@/src/lib/email-people";

/** Quién es la otra persona de este correo dentro del CRM: su contacto, su deal abierto y su próxima cita. */
export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });
    const organizationId = session.currentOrganizationId;
    if (!organizationId) return NextResponse.json({ error: "Falta la organización." }, { status: 400 });
    // La ruta ya exige permiso de Correo; estos datos son de Ventas y piden el suyo.
    if (!hasPermission(session.role, session.permissions, "crm")) return NextResponse.json({ error: "Sin permiso para ver contactos." }, { status: 403 });

    const { id } = await context.params;
    const email = await prisma.email.findFirst({ where: { id, organizationId }, select: { type: true, fromAddress: true, toAddress: true } });
    if (!email) return NextResponse.json({ error: "Este correo ya no existe." }, { status: 404 });

    const address = addressesIn(email.type === "RECEIVED" ? email.fromAddress : email.toAddress)[0] ?? null;
    if (!address) return NextResponse.json({ address: null, canCreate: false, contact: null, deal: null, appointment: null });

    const [{ data: contacts }, own] = await Promise.all([
      withCompanyName((omit) => prisma.contact.findMany({
        where: { organizationId, email: address },
        orderBy: { updatedAt: "desc" },
        take: 5,
        omit,
        include: { company: { select: { name: true } } },
      })),
      prisma.company.count({ where: { organizationId, OR: [{ smtpFromEmail: address }, { smtpUser: address }, { imapUser: address }] } }),
    ]);
    const contactIds = contacts.map((c) => c.id);
    const [deal, appointment] = await Promise.all([
      contactIds.length === 0 ? null : prisma.deal.findFirst({
        where: { organizationId, contactId: { in: contactIds }, isArchived: false, stage: { isWon: false, isLost: false } },
        orderBy: { updatedAt: "desc" },
        select: { id: true, title: true, contactId: true, stage: { select: { name: true } } },
      }),
      prisma.appointment.findFirst({
        where: { organizationId, status: "CONFIRMED", startTime: { gte: new Date() }, OR: [{ guestEmail: address }, ...(contactIds.length > 0 ? [{ contactId: { in: contactIds } }] : [])] },
        orderBy: { startTime: "asc" },
        select: { id: true, startTime: true },
      }),
    ]);
    // Con el correo repetido en varios contactos, manda el que tiene el deal abierto.
    const contact = contacts.find((c) => c.id === deal?.contactId) ?? contacts[0] ?? null;

    return NextResponse.json({
      address,
      canCreate: !contact && own === 0 && !isAutomatedSender(address),
      contact: contact && { id: contact.id, name: [contact.firstName, contact.lastName].filter(Boolean).join(" "), company: contactCompany(contact) },
      deal: deal && { id: deal.id, title: deal.title, stage: deal.stage.name },
      appointment,
    });
  } catch (error) {
    console.error("GET /api/emails/[id]/context error:", error);
    return NextResponse.json({ error: "No se pudo buscar a esta persona en el CRM." }, { status: 500 });
  }
}
