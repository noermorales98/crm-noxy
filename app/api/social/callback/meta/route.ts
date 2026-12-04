import { NextResponse } from "next/server";
import { connectService, publicBaseUrl, requireOrg, socialError } from "@/src/lib/social/server";
import { NONCE_COOKIE, clearNonceOptions, readNonce } from "@/src/lib/social/nonce-cookie";
import { PICK_COOKIE, setPickOptions } from "@/src/lib/social/pick-cookie";

export async function GET(req: Request) {
  const ctx = await requireOrg();
  if (ctx instanceof NextResponse) return ctx;
  const q = new URL(req.url).searchParams;
  try {
    const r = await connectService().finish({
      code: q.get("code") ?? undefined,
      error: q.get("error") ?? undefined,
      state: q.get("state") ?? undefined,
      cookieNonce: readNonce(req.headers.get("cookie")),
      session: { orgId: ctx.orgId, userId: ctx.userId },
    });
    const res = NextResponse.redirect(`${publicBaseUrl()}${r.redirect}`, 302);
    res.cookies.set(NONCE_COOKIE, "", clearNonceOptions()); // el nonce se consume una sola vez
    if (r.pick) res.cookies.set(PICK_COOKIE, r.pick, setPickOptions()); // acceso cifrado para elegir las cuentas (15 min)
    return res;
  } catch (e) {
    return socialError(e, "No se pudo completar la conexión");
  }
}
