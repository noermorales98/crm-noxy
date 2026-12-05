import { purgeClientMedia, StoragePurgeError } from "@/src/lib/social/purge-server";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/src/lib/db";
import { isPaletteColor, normalizePaletteColor } from "@/src/lib/content-client-colors";
import { parseReminderDaysBefore } from "@/src/lib/content-reminder-options";
import { applyClientReminderSwitch } from "@/src/lib/content-reminder-bulk";
import { removeContentItemEvent, resyncClientContentEvents } from "@/src/lib/content-google-sync";

async function getClient(id: string, orgId: string) {
  return prisma.contentClient.findFirst({
    where: { id, organizationId: orgId },
    include: { phones: { orderBy: { createdAt: "asc" } } },
  });
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const orgId = (session as any).currentOrganizationId as string | undefined;
  if (!orgId) return NextResponse.json({ error: "Sin organización" }, { status: 400 });

  const { id } = await params;
  const client = await getClient(id, orgId);
  if (!client) return NextResponse.json({ error: "No encontrado" }, { status: 404 });
  return NextResponse.json(client);
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const orgId = (session as any).currentOrganizationId as string | undefined;
  if (!orgId) return NextResponse.json({ error: "Sin organización" }, { status: 400 });

  const { id } = await params;
  const existing = await getClient(id, orgId);
  if (!existing) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Cuerpo inválido" }, { status: 400 });

  const data: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim()) data.name = body.name.trim();
  if (typeof body.kind === "string") data.kind = body.kind === "cliente" ? "cliente" : "marca";
  if (typeof body.description === "string") data.description = body.description;
  if (typeof body.context === "string") data.context = body.context;
  if (typeof body.isActive === "boolean") data.isActive = body.isActive;
  // Regenerar enlace público (invalida el anterior)
  if (body.regenerateToken === true) data.publicToken = crypto.randomUUID().replace(/-/g, "");
  if (typeof body.reminderHour === "number" && Number.isFinite(body.reminderHour)) {
    data.reminderHour = Math.max(0, Math.min(23, Math.floor(body.reminderHour)));
  }
  if (typeof body.reminderMinute === "number" && Number.isFinite(body.reminderMinute)) {
    data.reminderMinute = Math.max(0, Math.min(59, Math.floor(body.reminderMinute)));
  }
  if (body.reminderDaysBefore !== undefined) {
    data.reminderDaysBefore = parseReminderDaysBefore(body.reminderDaysBefore, existing.reminderDaysBefore);
  }
  if (typeof body.remindersEnabled === "boolean") data.remindersEnabled = body.remindersEnabled;
  if (isPaletteColor(body.color)) data.color = normalizePaletteColor(body.color);

  const nameChanged = typeof data.name === "string" && data.name !== existing.name;
  const colorChanged = typeof data.color === "string" && data.color !== existing.color;

  const client = await prisma.contentClient.update({
    where: { id },
    data,
    include: { phones: { orderBy: { createdAt: "asc" } } },
  });

  if (body.applyToEnabledItems === true && typeof data.reminderDaysBefore === "number") {
    await prisma.contentItem.updateMany({
      where: { clientId: id, organizationId: orgId, reminderEnabled: true },
      data: { reminderDaysBefore: data.reminderDaysBefore },
    });
  }

  if (body.remindersEnabled === true) {
    await applyClientReminderSwitch(orgId, [id]);
  }

  if (nameChanged || colorChanged) {
    await resyncClientContentEvents(orgId, id);
  }

  return NextResponse.json(client);
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const orgId = (session as any).currentOrganizationId as string | undefined;
  if (!orgId) return NextResponse.json({ error: "Sin organización" }, { status: 400 });

  const { id } = await params;
  const existing = await getClient(id, orgId);
  if (!existing) return NextResponse.json({ error: "No encontrado" }, { status: 404 });

  // Primero (antes de tocar Google Calendar) los archivos del Social Hub: si el almacenamiento falla, el cliente NO se borra.
  try {
    await purgeClientMedia(orgId, id);
  } catch (e) {
    if (e instanceof StoragePurgeError) return NextResponse.json({ error: e.message }, { status: 502 });
    throw e;
  }

  const linked = await prisma.contentItem.findMany({
    where: { clientId: id, organizationId: orgId, googleEventId: { not: null } },
    select: { googleEventId: true },
  });
  for (const item of linked) {
    await removeContentItemEvent(orgId, item.googleEventId);
  }

  // Los videos que creó la medición automática llevan texto de Meta: se van con la marca (la FK solo los dejaría sin marca ni enlace).
  await prisma.video.deleteMany({ where: { organizationId: orgId, contentClientId: id, source: "SOCIAL" } });
  await prisma.contentClient.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
