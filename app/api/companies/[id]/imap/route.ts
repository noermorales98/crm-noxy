import { sealMailSecret } from "@/src/lib/mail-secret";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/db";
import { auth } from "@/auth";

export async function GET(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;

    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });
    }

    const currentOrganizationId = (session as any).currentOrganizationId;
    if (!currentOrganizationId) {
      return NextResponse.json({ error: "Falta la organización." }, { status: 400 });
    }

    const company = await prisma.company.findUnique({
      where: { id },
      select: {
        id: true,
        organizationId: true,
        imapHost: true,
        imapPort: true,
        imapUser: true,
        imapSecure: true,
      },
    });

    if (!company || company.organizationId !== currentOrganizationId) {
      return NextResponse.json({ error: "Esa cuenta ya no existe." }, { status: 404 });
    }

    return NextResponse.json(company, { status: 200 });
  } catch (error: any) {
    console.error("GET /api/companies/[id]/imap error:", error);
    return NextResponse.json({ error: "Algo falló en el servidor. Vuelve a intentarlo." }, { status: 500 });
  }
}

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;

    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });
    }

    const currentOrganizationId = (session as any).currentOrganizationId;
    if (!currentOrganizationId) {
      return NextResponse.json({ error: "Falta la organización." }, { status: 400 });
    }

    const company = await prisma.company.findUnique({
      where: { id },
      select: { organizationId: true },
    });

    if (!company || company.organizationId !== currentOrganizationId) {
      return NextResponse.json({ error: "Esa cuenta ya no existe." }, { status: 404 });
    }

    const body = await req.json();
    const { imapHost, imapPort, imapUser, imapPass, imapSecure } = body;

    const dataToUpdate: any = {
      imapHost: imapHost || null,
      imapPort: imapPort ? parseInt(imapPort, 10) : null,
      imapUser: imapUser || null,
      imapSecure: imapSecure ?? true,
      // Cambió la cuenta: la siguiente sincronización no espera el mínimo.
      lastEmailSyncAt: null,
      emailSyncAttemptAt: null,
    };

    if (imapPass) {
      dataToUpdate.imapPass = sealMailSecret(String(imapPass));
    }

    const updatedCompany = await prisma.company.update({
      where: { id },
      data: dataToUpdate,
      select: {
        id: true,
        imapHost: true,
        imapPort: true,
        imapUser: true,
        imapSecure: true,
      },
    });

    return NextResponse.json(
      { message: "IMAP settings saved successfully", company: updatedCompany },
      { status: 200 }
    );
  } catch (error: any) {
    console.error("PATCH /api/companies/[id]/imap error:", error);
    return NextResponse.json({ error: "Algo falló en el servidor. Vuelve a intentarlo." }, { status: 500 });
  }
}
