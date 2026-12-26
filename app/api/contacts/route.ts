import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { auth } from "@/auth";
import { sendWhatsAppNotification } from "@/src/lib/whatsapp";
import { createNotification } from "@/src/lib/notifications";
import { visibleContactWhere } from "@/src/lib/visible-contacts";
import { isMissingColumn, readContactInput, withCompanyName, type ContactInput } from "@/src/lib/contact-company";

const COLUMN_PENDING = "Aún no se puede guardar un nombre de empresa suelto: falta actualizar la base de datos. Elige una empresa de la lista o créala.";

/**
 * Qué ficha queda en el contacto. Un nombre escrito usa la ficha que ya se llame así; con `createCompany` la crea si no existe.
 * Devuelve `null` si `companyId` no es de esta organización.
 */
async function resolveCompany(tx: Prisma.TransactionClient, organizationId: string, input: ContactInput): Promise<Pick<ContactInput, "companyId" | "companyName"> | null> {
  if (input.companyId) {
    const found = await tx.company.count({ where: { id: input.companyId, organizationId } });
    return found ? { companyId: input.companyId, companyName: null } : null;
  }
  if (!input.companyName) return { companyId: input.companyId, companyName: input.companyName };
  // Si ya hay una ficha con ese nombre se enlaza, aunque la pantalla no llegara a cargar la lista de empresas.
  const company =
    (await tx.company.findFirst({ where: { organizationId, name: input.companyName }, select: { id: true } })) ??
    (input.createCompany ? await tx.company.create({ data: { name: input.companyName, organizationId }, select: { id: true } }) : null);
  return company ? { companyId: company.id, companyName: null } : { companyId: null, companyName: input.companyName };
}

export async function GET(req: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const currentOrganizationId = (session as any).currentOrganizationId;
    if (!currentOrganizationId) {
      return NextResponse.json({ error: "No organization context" }, { status: 400 });
    }

    const { data: contacts } = await withCompanyName((omit) => prisma.contact.findMany({
      omit,
      where: {
        organizationId: currentOrganizationId,
        ...visibleContactWhere,
      },
      orderBy: {
        createdAt: "desc",
      },
      include: {
        company: {
          select: { id: true, name: true },
        },
        sourceForm: {
          select: { id: true, name: true },
        },
      },
    }));

    return NextResponse.json(contacts);
  } catch (error: any) {
    console.error("GET /api/contacts error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const currentOrganizationId = (session as any).currentOrganizationId;
    if (!currentOrganizationId) {
      return NextResponse.json({ error: "No organization context" }, { status: 400 });
    }

    const parsed = readContactInput(await req.json().catch(() => null));
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const { firstName, lastName, email, phone } = parsed.data;

    const contact = await prisma.$transaction(async (tx) => {
      const company = await resolveCompany(tx, currentOrganizationId, parsed.data);
      if (!company) return null;
      const freeName = company.companyName || null;
      const created = await tx.contact.create({
        data: { firstName: firstName!, lastName, email, phone, companyId: company.companyId, organizationId: currentOrganizationId, ...(freeName ? { companyName: freeName } : {}) },
        include: { company: { select: { id: true, name: true } } },
      });
      return { ...created, companyName: freeName };
    });
    if (!contact) return NextResponse.json({ error: "Esa empresa ya no existe. Elige otra." }, { status: 400 });
    const companyLabel = contact.company?.name ?? contact.companyName;

    // In-app notification
    createNotification({
      organizationId: currentOrganizationId,
      type: "NEW_CONTACT",
      title: `Nuevo contacto: ${firstName}${lastName ? " " + lastName : ""}`,
      body: companyLabel ? `Empresa: ${companyLabel}` : undefined,
      link: "/contacts",
      entityId: contact.id,
    });

    // Fire & Forget WhatsApp Notification Trigger
    if (session.user.id) {
      prisma.callMeBot.findUnique({
        where: { userId: session.user.id }
      }).then((config: any) => {
        if (config && config.phone && config.apiKey) {
           sendWhatsAppNotification(
             config.phone, 
             config.apiKey, 
             `🚨 Nuevo contacto: ${firstName} ${lastName || ""}\nCRM Noxy`
           );
        }
      });
    }

    return NextResponse.json(contact, { status: 201 });
  } catch (error: any) {
    if (isMissingColumn(error)) return NextResponse.json({ error: COLUMN_PENDING }, { status: 409 });
    console.error("POST /api/contacts error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const currentOrganizationId = (session as any).currentOrganizationId;
    if (!currentOrganizationId) {
      return NextResponse.json({ error: "No organization context" }, { status: 400 });
    }

    const body = await req.json().catch(() => null);
    const id = typeof body?.id === "string" ? body.id : "";
    const parsed = readContactInput(body);
    if (!id) return NextResponse.json({ error: "Falta indicar qué contacto se edita." }, { status: 400 });
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const { firstName, lastName, email, phone } = parsed.data;

    const { data: existing, stored } = await withCompanyName((omit) => prisma.contact.findFirst({ where: { id, organizationId: currentOrganizationId }, omit }));
    if (!existing) return NextResponse.json({ error: "Ese contacto ya no existe." }, { status: 404 });

    const contact = await prisma.$transaction(async (tx) => {
      const company = await resolveCompany(tx, currentOrganizationId, parsed.data);
      if (!company) return null;
      const freeName = company.companyName;
      // Sin la columna en la base, solo se escribe si de verdad hay un nombre que guardar (y entonces se avisa).
      const writeName = freeName !== undefined && (stored || freeName !== null);
      const updated = await tx.contact.update({
        where: { id },
        data: { firstName, lastName, email, phone, companyId: company.companyId, ...(writeName ? { companyName: freeName } : {}) },
        include: { company: { select: { id: true, name: true } }, sourceForm: { select: { id: true, name: true } } },
      });
      return { ...updated, companyName: freeName === undefined ? (existing.companyName ?? null) : freeName };
    });
    if (!contact) return NextResponse.json({ error: "Esa empresa ya no existe. Elige otra." }, { status: 400 });

    return NextResponse.json(contact);
  } catch (error: any) {
    if (isMissingColumn(error)) return NextResponse.json({ error: COLUMN_PENDING }, { status: 409 });
    console.error("PUT /api/contacts error:", error);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
