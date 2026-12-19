import { z } from "zod";
import { deleteView, renameView, restoreView, saveLayout } from "@/src/lib/dashboard-views-service";
import { invalidBody, ok, respondError, unauthorized, viewsContext } from "../shared";

const idList = z.array(z.string().max(100)).max(100);
const bodySchema = z.union([
  z.object({ name: z.string().max(200) }).strict(),
  z.object({ widgets: idList, tabs: idList }).strict(),
  z.object({ restore: z.literal(true) }).strict(),
]);

type Params = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Params) {
  const session = await viewsContext();
  if (!session) return unauthorized();
  const { id } = await params;
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return invalidBody();
  const body = parsed.data;
  try {
    if ("name" in body) return ok(await renameView(session.store, session.ctx, id, body.name));
    if ("restore" in body) return ok(await restoreView(session.store, session.ctx, id));
    return ok(await saveLayout(session.store, session.ctx, id, body));
  } catch (error) {
    return respondError(error);
  }
}

export async function DELETE(_req: Request, { params }: Params) {
  const session = await viewsContext();
  if (!session) return unauthorized();
  const { id } = await params;
  const parsed = z.string().min(1).max(100).safeParse(id);
  if (!parsed.success) return invalidBody();
  try {
    return ok(await deleteView(session.store, session.ctx, parsed.data));
  } catch (error) {
    return respondError(error);
  }
}
