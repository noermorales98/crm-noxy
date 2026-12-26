import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/src/lib/db";
import { KB_LIVE } from "@/src/lib/kb-live";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params) {
  const session = await auth();
  const orgId = (session as any)?.currentOrganizationId as string | undefined;
  if (!session?.user || !orgId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;

  const page = await prisma.kbPage.findFirst({
    where: { ...KB_LIVE, id, organizationId: orgId },
    select: { id: true, isFolder: true },
  });
  if (!page) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (page.isFolder) return NextResponse.json({ revisions: [] });

  const revisions = await prisma.kbPageRevision.findMany({
    where: { pageId: id, organizationId: orgId, page: KB_LIVE },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true,
      title: true,
      createdAt: true,
      savedById: true,
      content: true,
      isPublished: true,
    },
  });

  // El autor se guarda solo como id: aquí se busca su nombre.
  const authorIds = [...new Set(revisions.map((r) => r.savedById).filter((value): value is string => Boolean(value)))];
  const authors = authorIds.length
    ? await prisma.user.findMany({ where: { id: { in: authorIds } }, select: { id: true, name: true, email: true } })
    : [];
  const authorNames = new Map(authors.map((user) => [user.id, user.name || user.email]));

  return NextResponse.json({
    revisions: revisions.map((r) => ({
      id: r.id,
      title: r.title,
      createdAt: r.createdAt,
      authorName: r.savedById ? authorNames.get(r.savedById) ?? null : null,
      isPublished: r.isPublished,
      preview: (r.content ?? "").slice(0, 120),
    })),
  });
}
