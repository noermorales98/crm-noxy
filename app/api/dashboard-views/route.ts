import { createBodySchema } from "@/src/lib/dashboard-views-schemas";
import { createView } from "@/src/lib/dashboard-views-service";
import { invalidBody, ok, respondError, unauthorized, viewsContext } from "./shared";

export async function POST(req: Request) {
  const session = await viewsContext();
  if (!session) return unauthorized();
  const parsed = createBodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return invalidBody();
  try {
    return ok(await createView(session.store, session.ctx, parsed.data), 201);
  } catch (error) {
    return respondError(error);
  }
}
