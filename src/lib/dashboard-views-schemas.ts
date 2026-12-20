import { z } from "zod";

/** Esquemas de cuerpo y de id de las rutas de vistas (puros: solo zod). */
export const viewIdSchema = z.string().min(1).max(100);

const idList = z.array(z.string().max(100)).max(100);

export const createBodySchema = z.object({
  name: z.string().max(200),
  from: z.enum(["mi-dia", "ventas", "contenido", "empty"]),
  /** Id de la vista que se copia (F10); si va, `from` se ignora. */
  copyOf: viewIdSchema.optional(),
});

export const patchBodySchema = z.union([
  z.object({ name: z.string().max(200) }).strict(),
  z.object({ widgets: idList, tabs: idList }).strict(),
  z.object({ restore: z.literal(true) }).strict(),
]);

export const activeBodySchema = z.object({ id: viewIdSchema });
