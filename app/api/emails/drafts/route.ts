import { NextResponse } from "next/server";
import { prisma } from "@/src/lib/db";
import { auth } from "@/auth";
import { normalizeDraft } from "@/src/lib/email-drafts";
import { attachmentRows, parseAttachments } from "@/src/lib/email-attachments";

// Crea un borrador. No envía nada: queda en /emails → Borradores para que la persona lo revise.
export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });
    const organizationId = session.currentOrganizationId;
    if (!organizationId) return NextResponse.json({ error: "Falta la organización." }, { status: 400 });

    const body = await req.json().catch(() => null);
    const companyId = typeof body?.companyId === "string" ? body.companyId : "";
    if (!companyId) return NextResponse.json({ error: "Elige la cuenta en la que se guarda el borrador." }, { status: 400 });
    const draft = normalizeDraft(body);
    if (!draft.ok) return NextResponse.json({ error: draft.error }, { status: 400 });
    const attachments = parseAttachments(body.attachments);
    if (!attachments.ok) return NextResponse.json({ error: attachments.error }, { status: 400 });

    const company = await prisma.company.findFirst({
      where: { id: companyId, organizationId },
      select: { id: true, name: true, smtpFromEmail: true, smtpUser: true },
    });
    if (!company) return NextResponse.json({ error: "Esa cuenta ya no existe." }, { status: 404 });

    // Idempotente: si el mismo borrador ya existe (la IA se vuelve a mostrar o se reintenta), se devuelve ese y no se duplica.
    // Con adjuntos no se compara: darlo por repetido perdería los archivos.
    // El guardado automático (`autosave`) tampoco: seguiría escribiendo encima de un borrador anterior.
    const dup = attachments.files.length > 0 || body.autosave === true ? null : await prisma.email.findFirst({
      where: { organizationId, companyId: company.id, type: "DRAFT", toAddress: draft.data.toAddress, subject: draft.data.subject, bodyText: draft.data.bodyText },
      select: { id: true, subject: true, toAddress: true, companyId: true },
    });
    if (dup) return NextResponse.json({ email: dup, duplicate: true }, { status: 200 });

    const email = await prisma.email.create({
      data: {
        ...draft.data,
        type: "DRAFT",
        isRead: true,
        fromAddress: company.smtpFromEmail || company.smtpUser || "",
        fromName: company.name,
        companyId: company.id,
        organizationId,
        ...(attachments.files.length > 0 ? { attachments: { create: attachmentRows(attachments.files) } } : {}),
      },
      select: { id: true, subject: true, toAddress: true, companyId: true },
    });
    return NextResponse.json({ email }, { status: 201 });
  } catch (error) {
    console.error("POST /api/emails/drafts error:", error);
    return NextResponse.json({ error: "No se pudo guardar el borrador. Vuelve a intentarlo." }, { status: 500 });
  }
}
