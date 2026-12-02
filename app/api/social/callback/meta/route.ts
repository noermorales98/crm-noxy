import { NextResponse } from "next/server";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import { connectService, publicBaseUrl, requireOrg } from "@/src/lib/social/server";

const NONCE_COOKIE = "noxy_social_nonce";

function cookieOf(req: Request, name: string): string {
  const m = (req.headers.get("cookie") ?? "").split(";").map((c) => c.trim()).find((c) => c.startsWith(`${name}=`));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : "";
}

export async function GET(req: Request) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const q = new URL(req.url).searchParams;
  try {
    const r = await connectService().finish({
      code: q.get("code") ?? undefined,
      error: q.get("error") ?? undefined,
      state: q.get("state") ?? undefined,
      cookieNonce: cookieOf(req, NONCE_COOKIE),
      session: { orgId: ctx.orgId, userId: ctx.userId },
    });
    const res = NextResponse.redirect(`${publicBaseUrl()}${r.redirect}`, 302);
    res.cookies.set(NONCE_COOKIE, "", { httpOnly: true, secure: true, sameSite: "lax", path: "/api/social/callback/meta", maxAge: 0 }); // el nonce se consume una sola vez
    return res;
  } catch (e) {
    return jsonFromUnknownError(e, "No se pudo completar la conexión");
  }
}
