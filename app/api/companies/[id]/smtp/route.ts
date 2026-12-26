import { sealMailSecret } from "@/src/lib/mail-secret";
import { PASSWORD_AGAIN, passwordChange } from "@/src/lib/mail-target";
import { NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { auth } from "@/auth";

/** Si hay una contraseña guardada, sin leerla. */
const hasSavedPassword = async (id: string) => (await prisma.company.count({ where: { id, NOT: [{ smtpPass: null }, { smtpPass: "" }] } })) > 0;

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
         smtpHost: true,
         smtpPort: true,
         smtpUser: true,
         smtpFromEmail: true,
         smtpSecure: true,
      }
    });

    if (!company || company.organizationId !== currentOrganizationId) {
       return NextResponse.json({ error: "Esa cuenta ya no existe." }, { status: 404 });
    }

    return NextResponse.json({ ...company, hasPassword: await hasSavedPassword(id) }, { status: 200 });

  } catch (error: any) {
    console.error("GET /api/companies/[id]/smtp error:", error);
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
      select: { organizationId: true, smtpHost: true, smtpPort: true, smtpUser: true, smtpSecure: true },
    });

    if (!company || company.organizationId !== currentOrganizationId) {
       return NextResponse.json({ error: "Esa cuenta ya no existe." }, { status: 404 });
    }

    const body = await req.json();
    const { smtpHost, smtpPort, smtpUser, smtpPass, smtpFromEmail, smtpSecure } = body;

    const hasPassword = await hasSavedPassword(id);
    const change = passwordChange(
      "smtp",
      { host: company.smtpHost, port: company.smtpPort, user: company.smtpUser, secure: company.smtpSecure, hasPassword },
      { host: smtpHost, port: smtpPort, user: smtpUser, secure: smtpSecure, password: smtpPass },
    );
    if (change === "ask") return NextResponse.json({ error: PASSWORD_AGAIN }, { status: 400 });

    const dataToUpdate: Prisma.CompanyUpdateInput = { smtpFromEmail: smtpFromEmail || null };
    // Con la misma cuenta no se reescribe el servidor: otra petición a la vez no puede juntar contraseña y servidor distintos.
    if (change !== "keep") {
      dataToUpdate.smtpHost = smtpHost || null;
      dataToUpdate.smtpPort = smtpPort ? parseInt(smtpPort, 10) : null;
      dataToUpdate.smtpUser = smtpUser || null;
      dataToUpdate.smtpSecure = smtpSecure ?? true;
    }
    if (change === "clear") dataToUpdate.smtpPass = null;
    if (change === "replace") {
      dataToUpdate.smtpPass = sealMailSecret(String(smtpPass));
    }

    const updatedCompany = await prisma.company.update({
      where: { id },
      data: dataToUpdate,
      select: {
         id: true,
         smtpHost: true,
         smtpPort: true,
         smtpUser: true,
         smtpFromEmail: true,
         smtpSecure: true,
      }
    });

    return NextResponse.json({ message: "SMTP parameters saved successfully", company: updatedCompany }, { status: 200 });
  } catch (error: any) {
    console.error("PATCH /api/companies/[id]/smtp error:", error);
    return NextResponse.json({ error: "Algo falló en el servidor. Vuelve a intentarlo." }, { status: 500 });
  }
}
