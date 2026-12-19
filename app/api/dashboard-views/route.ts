import { z } from "zod";
import { createView } from "@/src/lib/dashboard-views-service";
import { invalidBody, ok, respondError, unauthorized, viewsContext } from "./shared";

const bodySchema = z.object({
  name: z.string().max(200),
  from: z.enum(["mi-dia", "ventas", "contenido", "empty"]),
});

export async function POST(req: Request) {
  const session = await viewsContext();
  if (!session) return unauthorized();
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return invalidBody();
  try {
    return ok(await createView(session.store, session.ctx, parsed.data), 201);
  } catch (error) {
    return respondError(error);
  }
}
