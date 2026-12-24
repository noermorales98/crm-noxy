import { openMailSecret } from "@/src/lib/mail-secret";
import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/db";
import { auth } from "@/auth";
import nodemailer from "nodemailer";
import { attachmentRows, parseAttachments } from "@/src/lib/email-attachments";
import { mailErrorMessage } from "@/src/lib/email-errors";
import { htmlToPlain } from "@/src/lib/email-compose";

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });
    }

    const currentOrganizationId = (session as any).currentOrganizationId;
    if (!currentOrganizationId) {
      return NextResponse.json({ error: "Falta la organización." }, { status: 400 });
    }

    const body = await req.json();
    const { companyId, to, cc, subject, bodyHtml, bodyText, scheduledAt, attachments, draftId, replyToId } = body;

    if (!companyId) return NextResponse.json({ error: "Elige la cuenta desde la que se envía." }, { status: 400 });
    const missing = [!to && "el destinatario", !subject && "el asunto", !bodyHtml && "el mensaje"].filter(Boolean);
    if (missing.length > 0) return NextResponse.json({ error: `Falta ${missing.join(", ")}.` }, { status: 400 });

    const parsed = parseAttachments(attachments);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const parsedAttachments = parsed.files;
    const plainText: string = bodyText || htmlToPlain(bodyHtml);

    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: {
        id: true,
        name: true,
        organizationId: true,
        smtpHost: true,
        smtpPort: true,
        smtpUser: true,
        smtpPass: true,
        smtpFromEmail: true,
        smtpSecure: true,
      },
    });

    if (!company || company.organizationId !== currentOrganizationId) {
      return NextResponse.json({ error: "No se encontró la cuenta de envío." }, { status: 404 });
    }

    if (!company.smtpHost || !company.smtpUser || !company.smtpPass) {
      return NextResponse.json(
        { error: "Esta cuenta no tiene configurado el envío. Ábrela desde «Cuentas» y completa los datos de envío." },
        { status: 422 }
      );
    }

    const scheduledDate = scheduledAt ? new Date(scheduledAt) : null;
    const isScheduled = scheduledDate !== null && scheduledDate > new Date();

    let messageIdResult: string | null = null;

    // Una respuesta lleva la referencia del original: así queda en la misma conversación de quien la recibe.
    const original =
      typeof replyToId === "string" && replyToId
        ? await prisma.email.findFirst({ where: { id: replyToId, organizationId: currentOrganizationId }, select: { messageId: true } })
        : null;

    if (!isScheduled) {
      // Send immediately
      const transporter = nodemailer.createTransport({
        host: company.smtpHost,
        port: company.smtpPort || 465,
        secure: company.smtpSecure ?? true,
        auth: { user: company.smtpUser, pass: openMailSecret(company.smtpPass) ?? undefined },
      });

      const mailOptions: any = {
        from: `"${company.name}" <${company.smtpFromEmail || company.smtpUser}>`,
        to,
        subject,
        html: bodyHtml,
        text: plainText,
      };
      if (original?.messageId) {
        mailOptions.inReplyTo = original.messageId;
        mailOptions.references = original.messageId;
      }
      if (cc) mailOptions.cc = cc;
      if (parsedAttachments.length > 0) {
        mailOptions.attachments = parsedAttachments.map((a) => ({
          filename: a.filename,
          content: a.content,
          contentType: a.contentType,
        }));
      }

      try {
        const info = await transporter.sendMail(mailOptions);
        messageIdResult = info.messageId || null;
      } catch (error) {
        console.error("POST /api/emails/send smtp error:", error);
        return NextResponse.json({ error: mailErrorMessage(error) }, { status: 502 });
      }
    }

    // Save email to DB (with or without messageId for scheduled)
    const sentEmail = await prisma.email.create({
      data: {
        messageId: messageIdResult,
        subject,
        fromAddress: company.smtpFromEmail || company.smtpUser!,
        fromName: company.name,
        toAddress: to,
        ccAddress: cc || null,
        bodyHtml,
        bodyText: plainText || null,
        type: "SENT",
        isRead: true,
        companyId: company.id,
        organizationId: currentOrganizationId,
        receivedAt: isScheduled ? scheduledDate! : new Date(),
        scheduledAt: isScheduled ? scheduledDate : null,
        ...(parsedAttachments.length > 0
          ? {
              attachments: { create: attachmentRows(parsedAttachments) },
            }
          : {}),
      },
    });

    // Si el correo salió de un borrador, el borrador ya cumplió: se quita (solo uno de esta organización y de tipo borrador).
    if (typeof draftId === "string" && draftId) {
      await prisma.email
        .deleteMany({ where: { id: draftId, organizationId: currentOrganizationId, type: "DRAFT" } })
        .catch((err: unknown) => console.error("No se pudo quitar el borrador enviado:", err));
    }

    return NextResponse.json(
      {
        message: isScheduled ? "Correo programado exitosamente" : "Email enviado exitosamente",
        email: sentEmail,
        scheduled: isScheduled,
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error("POST /api/emails/send error:", error);
    return NextResponse.json({ error: "No se pudo enviar el correo. Vuelve a intentarlo." }, { status: 500 });
  }
}
