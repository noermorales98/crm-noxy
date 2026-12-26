import { sealMailSecret } from "@/src/lib/mail-secret";
import { PASSWORD_AGAIN, passwordChange } from "@/src/lib/mail-target";
import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { auth } from "@/auth";

/** Si hay una contraseña guardada, sin leerla. */
const hasSavedPassword = async (id: string) => (await prisma.company.count({ where: { id, NOT: [{ imapPass: null }, { imapPass: "" }] } })) > 0;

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

    return NextResponse.json({ ...company, hasPassword: await hasSavedPassword(id) }, { status: 200 });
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
      select: { organizationId: true, imapHost: true, imapPort: true, imapUser: true, imapSecure: true },
    });

    if (!company || company.organizationId !== currentOrganizationId) {
      return NextResponse.json({ error: "Esa cuenta ya no existe." }, { status: 404 });
    }

    const body = await req.json();
    const { imapHost, imapPort, imapUser, imapPass, imapSecure } = body;

    const hasPassword = await hasSavedPassword(id);
    const change = passwordChange(
      "imap",
      { host: company.imapHost, port: company.imapPort, user: company.imapUser, secure: company.imapSecure, hasPassword },
      { host: imapHost, port: imapPort, user: imapUser, secure: imapSecure, password: imapPass },
    );
    if (change === "ask") return NextResponse.json({ error: PASSWORD_AGAIN }, { status: 400 });

    // Cambió la cuenta: la siguiente sincronización no espera el mínimo.
    const dataToUpdate: Prisma.CompanyUpdateInput = { lastEmailSyncAt: null, emailSyncAttemptAt: null };
    // Con la misma cuenta no se reescribe el servidor: otra petición a la vez no puede juntar contraseña y servidor distintos.
    if (change !== "keep") {
      dataToUpdate.imapHost = imapHost || null;
      dataToUpdate.imapPort = imapPort ? parseInt(imapPort, 10) : null;
      dataToUpdate.imapUser = imapUser || null;
      dataToUpdate.imapSecure = imapSecure ?? true;
    }
    if (change === "clear") dataToUpdate.imapPass = null;
    if (change === "replace") {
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
