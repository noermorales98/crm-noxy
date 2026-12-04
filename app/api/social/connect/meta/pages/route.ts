import { NextResponse } from "next/server";
import { z } from "zod";
import { connectService, requireOrg, socialError } from "@/src/lib/social/server";
import { PICK_COOKIE, clearPickOptions, readPick } from "@/src/lib/social/pick-cookie";

export const dynamic = "force-dynamic";

/** Páginas y cuentas de Instagram que Meta dejó ver en la conexión en curso (sin tokens). */
export async function GET(req: Request) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  try {
    const r = await connectService().listPages({ pick: readPick(req.headers.get("cookie")), session: { orgId: ctx.orgId, userId: ctx.userId } });
    return NextResponse.json(r.body, { status: r.status, headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return socialError(e, "No se pudieron leer las páginas");
  }
}

const body = z.object({
  pages: z.array(z.object({ pageId: z.string().min(1).max(191), facebook: z.boolean(), instagram: z.boolean() })).min(1).max(250),
});

/** Conecta solo lo que la persona marcó. */
export async function POST(req: Request) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  try {
    const r = await connectService().savePages({ pick: readPick(req.headers.get("cookie")), session: { orgId: ctx.orgId, userId: ctx.userId }, selections: parsed.data.pages });
    const res = NextResponse.json(r.body, { status: r.status });
    if (r.status === 200 || r.status === 410) res.cookies.set(PICK_COOKIE, "", clearPickOptions()); // un solo uso
    return res;
  } catch (e) {
    return socialError(e, "No se pudieron conectar las cuentas");
  }
}
