import { activeBodySchema } from "@/src/lib/dashboard-views-schemas";
import { setActiveView } from "@/src/lib/dashboard-views-service";
import { invalidBody, ok, respondError, unauthorized, viewsContext } from "../shared";

// Next.js evalúa este segmento estático antes que `[id]`, así que `active` nunca se confunde con un id.
export async function PUT(req: Request) {
  const session = await viewsContext();
  if (!session) return unauthorized();
  const parsed = activeBodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return invalidBody();
  try {
    return ok(await setActiveView(session.store, session.ctx, parsed.data.id));
  } catch (error) {
    return respondError(error);
  }
}
