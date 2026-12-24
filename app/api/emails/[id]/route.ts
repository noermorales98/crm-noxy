import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/db";
import { auth } from "@/auth";
import { normalizeDraft } from "@/src/lib/email-drafts";
import { attachmentRows, parseAttachments } from "@/src/lib/email-attachments";
import { markEmailNotificationsSeen } from "@/src/lib/notifications";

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

    const email = await prisma.email.findUnique({
      where: { id },
      include: {
        company: { select: { id: true, name: true } },
        attachments: { select: { id: true, filename: true, contentType: true, size: true } },
      },
    });

    if (!email || email.organizationId !== currentOrganizationId) {
      return NextResponse.json({ error: "Este correo ya no existe." }, { status: 404 });
    }

    // Mark as read automatically on open
    if (!email.isRead) {
      await prisma.email.update({ where: { id }, data: { isRead: true } });
    }

    // Abrir el correo también quita su aviso, aunque no se haya pulsado la notificación.
    const seenNotificationIds = await markEmailNotificationsSeen(currentOrganizationId, email);

    return NextResponse.json({ ...email, isRead: true, seenNotificationIds }, { status: 200 });
  } catch (error: any) {
    console.error("GET /api/emails/[id] error:", error);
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

    const email = await prisma.email.findUnique({
      where: { id },
      select: { organizationId: true, type: true, toAddress: true, ccAddress: true, subject: true, bodyHtml: true },
    });

    if (!email || email.organizationId !== currentOrganizationId) {
      return NextResponse.json({ error: "Este correo ya no existe." }, { status: 404 });
    }

    const body = await req.json();
    const { isRead, isArchived, isSpam } = body;

    // Editar el contenido solo es posible en borradores: un correo recibido o enviado no se reescribe.
    if (email.type === "DRAFT" && ["to", "cc", "subject", "body", "bodyHtml"].some((k) => k in body)) {
      // Lo que no se envía se conserva: un cambio de asunto no borra el cuerpo.
      const hasBody = "body" in body || "bodyHtml" in body;
      const draft = normalizeDraft({
        to: "to" in body ? body.to : email.toAddress,
        cc: "cc" in body ? body.cc : email.ccAddress,
        subject: "subject" in body ? body.subject : email.subject,
        body: hasBody ? body.body : undefined,
        bodyHtml: hasBody ? body.bodyHtml : email.bodyHtml,
      });
      if (!draft.ok) return NextResponse.json({ error: draft.error }, { status: 400 });
      // Si llega la lista de adjuntos, sustituye a la guardada; si no llega, no se toca.
      const attachments = "attachments" in body ? parseAttachments(body.attachments) : null;
      if (attachments && !attachments.ok) return NextResponse.json({ error: attachments.error }, { status: 400 });
      // Cambiar la cuenta de envío mueve el borrador a esa cuenta, siempre dentro de la organización.
      const company = typeof body.companyId === "string" && body.companyId
        ? await prisma.company.findFirst({ where: { id: body.companyId, organizationId: currentOrganizationId }, select: { id: true, name: true, smtpFromEmail: true, smtpUser: true } })
        : null;
      if (body.companyId && !company) return NextResponse.json({ error: "Esa cuenta ya no existe." }, { status: 400 });
      const sender = company ? { companyId: company.id, fromAddress: company.smtpFromEmail || company.smtpUser || "", fromName: company.name } : {};
      const saved = await prisma.email.update({
        where: { id },
        data: { ...draft.data, ...sender, ...(attachments ? { attachments: { deleteMany: {}, create: attachmentRows(attachments.files) } } : {}) },
      });
      return NextResponse.json(saved, { status: 200 });
    }

    // Cancelar un envío programado: vuelve a Borradores. Solo si aún no salió (sin messageId), comprobado en la misma escritura.
    if (body.cancelSchedule === true) {
      const { count } = await prisma.email.updateMany({
        where: { id, organizationId: currentOrganizationId, type: "SENT", scheduledAt: { not: null }, messageId: null },
        data: { type: "DRAFT", scheduledAt: null, receivedAt: new Date() },
      });
      if (count === 0) return NextResponse.json({ error: "Este correo ya se envió." }, { status: 409 });
      return NextResponse.json({ id }, { status: 200 });
    }

    const dataToUpdate: any = {};
    if (typeof isRead === "boolean") dataToUpdate.isRead = isRead;
    if (typeof isArchived === "boolean") dataToUpdate.isArchived = isArchived;
    if (typeof isSpam === "boolean") {
      dataToUpdate.isSpam = isSpam;
      // "No es spam" always lands in Inbox — never try to restore a previous archived state.
      if (isSpam === false) dataToUpdate.isArchived = false;
    }

    const updated = await prisma.email.update({ where: { id }, data: dataToUpdate });
    // Leerlo, archivarlo o mandarlo a spam desde la lista cuenta como atendido.
    const handled = isRead === true || isArchived === true || isSpam === true;
    const seenNotificationIds = handled ? await markEmailNotificationsSeen(currentOrganizationId, updated) : [];
    return NextResponse.json({ ...updated, seenNotificationIds }, { status: 200 });
  } catch (error: any) {
    console.error("PATCH /api/emails/[id] error:", error);
    return NextResponse.json({ error: "Algo falló en el servidor. Vuelve a intentarlo." }, { status: 500 });
  }
}

export async function DELETE(req: Request, context: { params: Promise<{ id: string }> }) {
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

    const email = await prisma.email.findUnique({
      where: { id },
      select: { id: true, organizationId: true, companyId: true, messageId: true, subject: true, fromName: true, fromAddress: true, createdAt: true },
    });

    if (!email || email.organizationId !== currentOrganizationId) {
      return NextResponse.json({ error: "Este correo ya no existe." }, { status: 404 });
    }

    await prisma.$transaction(async (tx) => {
      if (email.messageId) {
        await tx.deletedEmail.upsert({
          where: {
            companyId_messageId: {
              companyId: email.companyId,
              messageId: email.messageId,
            },
          },
          create: {
            messageId: email.messageId,
            companyId: email.companyId,
            organizationId: email.organizationId,
          },
          update: {},
        });
      }
      await tx.email.delete({ where: { id } });
    });

    const seenNotificationIds = await markEmailNotificationsSeen(currentOrganizationId, email);
    return NextResponse.json({ message: "Email deleted", seenNotificationIds }, { status: 200 });
  } catch (error: any) {
    console.error("DELETE /api/emails/[id] error:", error);
    return NextResponse.json({ error: "Algo falló en el servidor. Vuelve a intentarlo." }, { status: 500 });
  }
}
