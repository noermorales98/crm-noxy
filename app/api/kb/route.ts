import { NextResponse, after } from "next/server";
import { z } from "zod";
import { autoSync } from "@/src/lib/notion-sync";
import { auth } from "@/auth";
import { prisma } from "@/src/lib/db";
import { defaultIconForNewPage } from "@/src/lib/kb-icons";
import { createKbPage } from "@/src/lib/kb-create";
import { publicProjectPages } from "@/src/lib/kb-public-projects";
import { markdownContentSnippet } from "@/src/lib/kb-search-snippet";
import { KB_LIVE } from "@/src/lib/kb-live";

const newPageSchema = z.object({
  title: z.string().trim().max(190).nullish(),
  emoji: z.string().max(190).nullish(),
  iconColor: z.string().max(60).nullish(),
  iconBg: z.string().max(60).nullish(),
  parentId: z.string().max(191).nullish(),
  content: z.string().nullish(),
  isFolder: z.boolean().nullish(),
  /** Documento creado desde la ficha de un cliente: queda relacionado con él. */
  clientId: z.string().max(191).nullish(),
});

const kbPageSelect = {
  id: true,
  title: true,
  emoji: true,
  iconColor: true,
  iconBg: true,
  parentId: true,
  sortOrder: true,
  isFolder: true,
  isPublished: true,
  updatedAt: true,
  share: { select: { isEnabled: true, includeChildren: true } },
  _count: { select: { children: { where: KB_LIVE }, relations: true, suggestions: { where: { status: "PENDING" } } } },
} as const;

type WithShare = { share: { isEnabled: boolean; includeChildren: boolean } | null };

/** `publicProject`: proyecto público que la enseña. El enlace público no sale entero (lleva su clave): solo si está activo y si incluye lo de dentro. */
function toRow<T extends WithShare & { id: string }>({ share, ...page }: T, inProjects: ReadonlyMap<string, string>) {
  return { ...page, publicProject: inProjects.get(page.id) ?? null, isShared: Boolean(share?.isEnabled), sharesChildren: Boolean(share?.isEnabled && share.includeChildren) };
}

export async function GET(req: Request) {
  const session = await auth();
  const orgId = (session as any)?.currentOrganizationId as string | undefined;
  if (!session?.user || !orgId) return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const parentId = searchParams.get("parentId");
  const all = searchParams.get("all") === "true";

  // Búsqueda en el título y en el texto; el trozo encontrado vuelve en `snippet`.
  const q = searchParams.get("q")?.trim() ?? "";
  if (q) {
    const found = await prisma.kbPage.findMany({
      where: { ...KB_LIVE, organizationId: orgId, OR: [{ title: { contains: q } }, { content: { contains: q } }] },
      select: { ...kbPageSelect, content: true },
      orderBy: { updatedAt: "desc" },
      take: 100,
    });
    const inProjects = await publicProjectPages(prisma, orgId);
    return NextResponse.json(found.map(({ content, ...page }) => ({ ...toRow(page, inProjects), snippet: markdownContentSnippet(content, q) })));
  }


  const pages = await prisma.kbPage.findMany({
    where: { ...KB_LIVE, organizationId: orgId, ...(!all && { parentId: parentId ?? null }) },
    select: kbPageSelect,
    orderBy: [{ sortOrder: "asc" }, { updatedAt: "desc" }],
  });

  const inProjects = await publicProjectPages(prisma, orgId);
  return NextResponse.json(pages.map((page) => toRow(page, inProjects)));
}

export async function POST(req: Request) {
  const session = await auth();
  const orgId = (session as any)?.currentOrganizationId as string | undefined;
  if (!session?.user || !orgId) return NextResponse.json({ error: "Tu sesión terminó. Vuelve a entrar." }, { status: 401 });

  const parsed = newPageSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  const { title, emoji, iconColor, iconBg, parentId, content, clientId } = parsed.data;
  const folder = parsed.data.isFolder ?? false;

  const client = clientId ? await prisma.client.findFirst({ where: { id: clientId, organizationId: orgId }, select: { id: true, name: true } }) : null;
  if (clientId && !client) return NextResponse.json({ error: "Ese cliente ya no existe." }, { status: 404 });

  const defaults = defaultIconForNewPage(folder);
  const created = await createKbPage(prisma, {
    organizationId: orgId,
    title: title || "Sin título",
    emoji: emoji ?? defaults.emoji,
    iconColor: iconColor ?? defaults.iconColor,
    iconBg: iconBg ?? defaults.iconBg,
    parentId: parentId || null,
    content: content || "",
    isFolder: folder,
    markdownTheme: "minimal",
    relations: client ? [{ entityType: "CLIENT", entityId: client.id, entityLabel: client.name }] : [],
  });
  if (!created.ok) {
    return created.reason === "parent-missing"
      ? NextResponse.json({ error: "Esa carpeta ya no existe." }, { status: 404 })
      : NextResponse.json({ error: "Solo se pueden crear carpetas dentro de otras carpetas o en la raíz" }, { status: 400 });
  }
  const { page } = created;

  if (!folder) after(() => autoSync(orgId, "doc", page.id));
  return NextResponse.json(page, { status: 201 });
}
