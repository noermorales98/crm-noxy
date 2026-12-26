import { NextResponse, after } from "next/server";
import { autoSync } from "@/src/lib/notion-sync";
import { auth } from "@/auth";
import { prisma } from "@/src/lib/db";
import { saveKbPage } from "@/src/lib/kb-content-save";
import { getFolderStatsAndTree } from "@/src/lib/kb-folder-stats";
import { DEFAULT_MARKDOWN_THEME, isValidMarkdownTheme } from "@/src/lib/kb-markdown-themes";
import { createKbPageRevisionIfChanged } from "@/src/lib/kb-revisions";
import { publicProjectPages } from "@/src/lib/kb-public-projects";
import { KbParentError, isInside, trashKbPage } from "@/src/lib/kb-trash";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import { kbTextVersion } from "@/src/lib/kb-version";
import { KB_LIVE } from "@/src/lib/kb-live";

type Params = { params: Promise<{ id: string }> };

const childSelect = {
  id: true,
  title: true,
  emoji: true,
  iconColor: true,
  iconBg: true,
  sortOrder: true,
  updatedAt: true,
  isFolder: true,
  isPublished: true,
  share: { select: { isEnabled: true } },
  _count: { select: { children: { where: KB_LIVE }, suggestions: { where: { status: "PENDING" } } } },
} as const;

export async function GET(_req: Request, { params }: Params) {
  const session = await auth();
  const orgId = (session as any)?.currentOrganizationId as string | undefined;
  if (!session?.user || !orgId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  const page = await prisma.kbPage.findFirst({
    where: { ...KB_LIVE, id, organizationId: orgId },
    include: {
      parent: { select: { id: true, title: true, emoji: true, iconColor: true, iconBg: true, parentId: true } },
      children: {
        where: KB_LIVE,
        select: childSelect,
        orderBy: [{ sortOrder: "asc" }, { updatedAt: "desc" }],
      },
      relations: { orderBy: { createdAt: "asc" } },
      share: { select: { role: true, isEnabled: true, includeChildren: true } },
    },
  });

  if (!page) return NextResponse.json({ error: "Este documento ya no existe." }, { status: 404 });

  const ancestorIds: string[] = [];
  let currentParentId = page.parentId;
  // Un ciclo heredado no deja la petición dando vueltas.
  while (currentParentId && !ancestorIds.includes(currentParentId)) {
    ancestorIds.unshift(currentParentId);
    const parent = await prisma.kbPage.findFirst({
      where: { ...KB_LIVE, id: currentParentId, organizationId: orgId },
      select: { parentId: true },
    });
    if (!parent) break;
    currentParentId = parent.parentId;
  }

  const ancestors =
    ancestorIds.length > 0
      ? await prisma.kbPage.findMany({
          where: { ...KB_LIVE, id: { in: ancestorIds }, organizationId: orgId },
          select: { id: true, title: true, emoji: true, iconColor: true, iconBg: true, isFolder: true, share: { select: { isEnabled: true, includeChildren: true } } },
        }).then((rows) => {
          const byId = new Map(rows.map((r) => [r.id, r]));
          return ancestorIds.map((aid) => byId.get(aid)).filter(Boolean) as Array<{
            id: string;
            title: string;
            emoji: string | null;
            iconColor: string | null;
            iconBg: string | null;
            isFolder: boolean;
            share: { isEnabled: boolean; includeChildren: boolean } | null;
          }>;
        })
      : [];

  let folderStats = null;
  let tree = null;
  if (page.isFolder) {
    const stats = await getFolderStatsAndTree(orgId, id);
    if (stats) {
      folderStats = stats.folderStats;
      tree = stats.tree;
    }
  }

  // Compartida de verdad: por su propio enlace o por el de una carpeta que la contiene.
  const sharedByAncestor = [...ancestors].reverse().find((a) => a.share?.isEnabled && a.share.includeChildren);
  const { share, children, deletedAt: _deletedAt, trashRootId: _trashRootId, ...rest } = page;
  // También se abre si ella, o una carpeta que la contiene, está en un proyecto público. Una página enlazada no enseña sus subpáginas.
  const inProjects = await publicProjectPages(prisma, orgId);
  const projectFolder = inProjects.has(id) ? undefined : [...ancestors].reverse().find((a) => a.isFolder && inProjects.has(a.id));
  const publicProject = inProjects.get(projectFolder?.id ?? id) ?? null;
  const pendingCount = page.isFolder
    ? 0
    : await prisma.kbSuggestion.count({ where: { pageId: id, organizationId: orgId, status: "PENDING" } });

  return NextResponse.json({
    ...rest,
    children: children.map(({ share: childShare, ...child }) => ({ ...child, isShared: Boolean(childShare?.isEnabled) || inProjects.has(child.id) })),
    ancestorIds,
    ancestors: ancestors.map(({ id: ancestorId, title, emoji, iconColor, iconBg }) => ({ id: ancestorId, title, emoji, iconColor, iconBg })),
    folderStats,
    tree,
    isShared: Boolean(share?.isEnabled),
    sharesChildren: Boolean(share?.isEnabled && share.includeChildren),
    sharedBy: sharedByAncestor ? { id: sharedByAncestor.id, title: sharedByAncestor.title } : null,
    publicProject,
    publicProjectFolder: projectFolder?.title ?? null,
    // Si la cita se borró, no se ofrece un enlace roto.
    sourceAppointmentId: page.sourceAppointmentId && (await prisma.appointment.count({ where: { id: page.sourceAppointmentId, organizationId: orgId } })) > 0 ? page.sourceAppointmentId : null,
    pendingCount,
  });
}

export async function PATCH(req: Request, { params }: Params) {
  const session = await auth();
  const orgId = (session as any)?.currentOrganizationId as string | undefined;
  if (!session?.user || !orgId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  try {
    const body = await req.json();
    const { title, emoji, iconColor, iconBg, content, isPublished, parentId, sortOrder, markdownTheme, baseVersion } = body;

    const themeValue =
      markdownTheme !== undefined
        ? isValidMarkdownTheme(markdownTheme)
          ? markdownTheme
          : DEFAULT_MARKDOWN_THEME
        : undefined;

    const existing = await prisma.kbPage.findFirst({
      where: { ...KB_LIVE, id, organizationId: orgId },
      select: { id: true, isFolder: true, title: true, emoji: true, iconColor: true, iconBg: true, content: true, markdownTheme: true, isPublished: true },
    });
    if (!existing) return NextResponse.json({ error: "Este documento ya no existe." }, { status: 404 });

    if (parentId && !(await prisma.kbPage.findFirst({ where: { ...KB_LIVE, id: String(parentId), organizationId: orgId }, select: { id: true } }))) {
      return NextResponse.json({ error: "Esa carpeta ya no existe." }, { status: 404 });
    }
    if (parentId && (await isInside(prisma, orgId, String(parentId), id))) {
      return NextResponse.json({ error: "No puedes mover una carpeta dentro de sí misma" }, { status: 400 });
    }
    // El editor manda la huella del texto que tenía delante: si ya no es la misma, no se pisa el cambio de otra persona.
    const currentVersion = kbTextVersion(existing);
    if (typeof baseVersion === "string" && baseVersion !== currentVersion) {
      return NextResponse.json(
        { error: "La página cambió desde que la abriste", current: { title: existing.title, content: existing.content ?? "", version: currentVersion } },
        { status: 409 },
      );
    }

    // Lo que hay ahora queda en el historial antes de reemplazarlo (si llegó por otra vía, aún no estaba).
    if (!existing.isFolder && (title !== undefined || content !== undefined)) {
      await createKbPageRevisionIfChanged(id, orgId, undefined, existing).catch((err) => console.error("[kb PATCH] previous revision failed:", err));
    }

    // La condición sobre el texto cierra el hueco entre comprobar y escribir: si alguien guardó en medio, no coincide nada.
    const guarded = typeof baseVersion === "string";
    const written = await saveKbPage(
      { id, organizationId: orgId, ...(guarded && { title: existing.title, content: existing.content }) },
      {
        ...(title !== undefined && { title }),
        ...(emoji !== undefined && { emoji }),
        ...(iconColor !== undefined && { iconColor }),
        ...(iconBg !== undefined && { iconBg }),
        ...(content !== undefined && { content }),
        ...(isPublished !== undefined && { isPublished }),
        ...(parentId !== undefined && { parentId: parentId || null }),
        ...(sortOrder !== undefined && { sortOrder }),
        ...(themeValue !== undefined && { markdownTheme: themeValue }),
      },
    );

    if (written === 0 && guarded) {
      const now = await prisma.kbPage.findFirst({ where: { ...KB_LIVE, id, organizationId: orgId }, select: { title: true, content: true } });
      if (now) {
        return NextResponse.json(
          { error: "La página cambió desde que la abriste", current: { title: now.title, content: now.content ?? "", version: kbTextVersion(now) } },
          { status: 409 },
        );
      }
    }
    if (written === 0) return NextResponse.json({ error: "Este documento ya no existe." }, { status: 404 });

    const updated = await prisma.kbPage.findFirst({
      where: { ...KB_LIVE, id, organizationId: orgId },
    });

    if (updated && !updated.isFolder) {
      try {
        await createKbPageRevisionIfChanged(id, orgId, session.user.id, {
          title: updated.title,
          emoji: updated.emoji,
          iconColor: updated.iconColor,
          iconBg: updated.iconBg,
          content: updated.content,
          markdownTheme: updated.markdownTheme,
          isPublished: updated.isPublished,
        });
      } catch (revisionErr) {
        console.error("[kb PATCH] revision save failed:", revisionErr);
      }
    }

    if (updated && !updated.isFolder) after(() => autoSync(orgId, "doc", id));
    return NextResponse.json({ ok: true, updatedAt: updated?.updatedAt ?? null, version: updated ? kbTextVersion(updated) : null });
  } catch (err) {
    if (err instanceof KbParentError) return NextResponse.json({ error: err.message }, { status: err.status });
    console.error("[kb PATCH]", err);
    return NextResponse.json(
      { error: "Error al guardar la página", detail: err instanceof Error ? err.message : "Unknown" },
      { status: 500 }
    );
  }
}

/** Manda la página a la papelera. Con `?contenido=borrar` se va también lo de dentro; si no, sube a donde estaba. */
export async function DELETE(req: Request, { params }: Params) {
  const session = await auth();
  const orgId = (session as { currentOrganizationId?: string } | null)?.currentOrganizationId;
  if (!session?.user || !orgId) return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });

  const { id } = await params;
  const withContents = new URL(req.url).searchParams.get("contenido") === "borrar";
  try {
    const trashed = await trashKbPage(prisma, orgId, id, withContents);
    if (!trashed) return NextResponse.json({ error: "Este documento ya no existe." }, { status: 404 });
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return jsonFromUnknownError(error, "No se eliminó");
  }
}
