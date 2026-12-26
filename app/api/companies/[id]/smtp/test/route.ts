import { openMailSecret } from "@/src/lib/mail-secret";
import { PASSWORD_AGAIN, sameMailTarget } from "@/src/lib/mail-target";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/db";
import { auth } from "@/auth";
import nodemailer from "nodemailer";
import { mailErrorMessage } from "@/src/lib/email-errors";

export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;

    const session = await auth();
    if (!session?.user?.id) {
       return NextResponse.json({ error: "Inicia sesión para probar el envío." }, { status: 401 });
    }

    const currentOrganizationId = (session as any).currentOrganizationId;
    if (!currentOrganizationId) {
      return NextResponse.json({ error: "No hay una organización activa." }, { status: 400 });
    }

    // Fetch company + stored password from DB
    const company = await prisma.company.findUnique({
      where: { id },
      select: { organizationId: true, smtpPass: true, smtpHost: true, smtpPort: true, smtpUser: true, smtpSecure: true }
    });

    if (!company || company.organizationId !== currentOrganizationId) {
       return NextResponse.json({ error: "No se encontró la empresa." }, { status: 404 });
    }

    const body = await req.json();
    const { testEmail, smtpHost, smtpPort, smtpUser, smtpFromEmail, smtpSecure } = body;
    // La guardada solo sirve para su propio servidor: si no, bastaría poner otro para recibirla.
    const sameServer = sameMailTarget(
      "smtp",
      { host: company.smtpHost, port: company.smtpPort, user: company.smtpUser, secure: company.smtpSecure },
      { host: smtpHost, port: smtpPort, user: smtpUser, secure: smtpSecure },
    );
    // La contraseña guardada está cifrada: se abre; la que viene del formulario ya es texto.
    const smtpPass = body.smtpPass || (sameServer ? openMailSecret(company.smtpPass) : null) || "";

    if (!testEmail || !smtpHost || !smtpPort || !smtpUser) {
        return NextResponse.json({ error: "Faltan datos: servidor, puerto, usuario y correo de prueba." }, { status: 400 });
    }

    if (!smtpPass) {
        if (company.smtpPass && !sameServer) return NextResponse.json({ error: PASSWORD_AGAIN }, { status: 400 });
        return NextResponse.json({ error: "Falta la contraseña. Escríbela o guarda primero la configuración." }, { status: 400 });
    }

    // Con la guardada se conecta a lo guardado, nunca a lo que llega en la petición.
    const target = body.smtpPass
      ? { host: smtpHost, port: parseInt(smtpPort, 10) || 465, secure: smtpSecure ?? true, user: smtpUser }
      : { host: company.smtpHost ?? "", port: company.smtpPort || 465, secure: company.smtpSecure ?? true, user: company.smtpUser ?? "" };
    const transporter = nodemailer.createTransport({
      host: target.host,
      port: target.port,
      secure: target.secure,
      auth: { user: target.user, pass: smtpPass },
    });

    // Verify SMTP connection config
    await transporter.verify();

    // Send the test email
    const info = await transporter.sendMail({
      from: `"${smtpUser}" <${smtpFromEmail || smtpUser}>`,
      to: testEmail,
      subject: "Prueba de envío - CRM Noxy",
      html: "<p>Hola:</p><p>Si ves este correo, el envío de tu cuenta funciona en el CRM.</p>",
    });

    return NextResponse.json({ message: "Correo de prueba enviado.", messageId: info.messageId }, { status: 200 });

  } catch (error) {
    console.error("POST /api/companies/[id]/smtp/test error:", error);
    return NextResponse.json({ error: mailErrorMessage(error) }, { status: 502 });
  }
}
