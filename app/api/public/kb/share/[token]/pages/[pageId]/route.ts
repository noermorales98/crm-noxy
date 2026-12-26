import { NextResponse } from "next/server";
import {
  ShareAccessError,
  assertSharePageAccess,
  toPublicPagePayload,
} from "@/src/lib/kb-share-access";
import { prisma } from "@/src/lib/db";
import { saveKbPage } from "@/src/lib/kb-content-save";
import { createKbPageRevisionIfChanged } from "@/src/lib/kb-revisions";
import { kbTextVersion } from "@/src/lib/kb-version";
import { isTooBigForLink } from "@/src/lib/kb-suggestions";
import { KB_LIVE } from "@/src/lib/kb-live";

type Params = { params: Promise<{ token: string; pageId: string }> };

function publicJson(body: unknown, init: ResponseInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Content-Type", "application/json");
  return new NextResponse(JSON.stringify(body), { ...init, headers });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, PATCH, OPTIONS",
    },
  });
}

export async function GET(_req: Request, { params }: Params) {
  try {
    const { token, pageId } = await params;
    const { share, page } = await assertSharePageAccess(token, pageId, "READER");

    return publicJson({
      ...toPublicPagePayload(page),
      role: share.role,
      rootPageId: share.pageId,
    });
  } catch (err) {
    if (err instanceof ShareAccessError) {
      return publicJson({ error: err.message }, { status: err.status });
    }
    console.error("[public kb page GET]", err);
    return publicJson({ error: "Error del servidor" }, { status: 500 });
  }
}

export async function PATCH(req: Request, { params }: Params) {
  try {
    const { token, pageId } = await params;
    const { share, page } = await assertSharePageAccess(token, pageId, "EDITOR");

    if (page.isFolder) {
      return publicJson({ error: "No se puede editar una carpeta como documento" }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const data: { title?: string; content?: string } = {};
    if (typeof body.title === "string") data.title = body.title.slice(0, 191);
    if (typeof body.content === "string") data.content = body.content;

    if (data.content !== undefined && isTooBigForLink(data.content, page.content ?? "")) {
      return publicJson({ error: "El documento es demasiado grande: el tope es 1 MB. Quita texto y vuelve a guardar" }, { status: 413 });
    }

    if (Object.keys(data).length === 0) {
      return publicJson({ error: "Nada que actualizar" }, { status: 400 });
    }

    // Misma regla que en el CRM: si el texto cambió desde que se abrió, no se pisa.
    if (typeof body.baseVersion === "string" && body.baseVersion !== kbTextVersion(page)) {
      return publicJson({ error: "La página cambió desde que la abriste", current: { title: page.title, content: page.content ?? "" } }, { status: 409 });
    }
    // Lo que se reemplaza desde un enlace también queda en el historial del equipo.
    await createKbPageRevisionIfChanged(pageId, share.organizationId, undefined, page, 10 * 60 * 1000).catch((err) => console.error("[public kb page PATCH] revision failed:", err));

    const guarded = typeof body.baseVersion === "string";
    const written = await saveKbPage({ id: pageId, organizationId: share.organizationId, ...(guarded && { title: page.title, content: page.content }) }, data);

    const updated = await prisma.kbPage.findFirst({
      where: { ...KB_LIVE, id: pageId, organizationId: share.organizationId },
    });
    if (!updated) return publicJson({ error: "Not found" }, { status: 404 });
    if (written === 0) {
      return publicJson({ error: "La página cambió desde que la abriste", current: { title: updated.title, content: updated.content ?? "" } }, { status: 409 });
    }

    return publicJson(toPublicPagePayload(updated));
  } catch (err) {
    if (err instanceof ShareAccessError) {
      return publicJson({ error: err.message }, { status: err.status });
    }
    console.error("[public kb page PATCH]", err);
    return publicJson({ error: "Error del servidor" }, { status: 500 });
  }
}
