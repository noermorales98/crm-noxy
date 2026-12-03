import { NextResponse } from "next/server";
import { z } from "zod";
import { connectService, requireOrg, socialError } from "@/src/lib/social/server";
import { NONCE_COOKIE, setNonceOptions } from "@/src/lib/social/nonce-cookie";


const query = z.object({ clientId: z.string().min(1).max(191) });

export async function GET(req: Request) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const parsed = query.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!parsed.success) return NextResponse.json({ error: "Datos inválidos" }, { status: 400 });
  try {
    const r = await connectService().start({ orgId: ctx.orgId, userId: ctx.userId, clientId: parsed.data.clientId });
    if (r.status !== 200) return NextResponse.json(r.body, { status: r.status });
    const res = NextResponse.redirect(r.body.url, 302);
    res.cookies.set(NONCE_COOKIE, r.body.nonce, setNonceOptions());
    return res;
  } catch (e) {
    return socialError(e, "No se pudo iniciar la conexión");
  }
}
