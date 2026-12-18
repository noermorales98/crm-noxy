import { z } from "zod";

export const FOLLOW_UP_DONE_TEXT = "Seguimiento hecho";
export const UNDO_WINDOW_MS = 10 * 60 * 1000;

export const followUpBodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("complete") }),
  z.object({
    action: z.literal("undo"),
    previousFollowUpAt: z.string().datetime().nullable(),
    activityId: z.string().min(1),
  }),
]);

/** Se lanza dentro de la transacción para revertirla cuando una condición falla tras una escritura. */
export class UndoConflictError extends Error {
  constructor() {
    super("El deal ya tiene un seguimiento nuevo");
    this.name = "UndoConflictError";
  }
}

/**
 * Operaciones de BD, ya ligadas a una transacción por quien las construye.
 * Las escrituras son condicionales (updateMany/deleteMany) y devuelven si
 * afectaron exactamente una fila: la lectura previa no basta bajo concurrencia.
 */
export type FollowUpDeps = {
  findDeal(organizationId: string, dealId: string): Promise<{ id: string; followUpAt: Date | null } | null>;
  /** Pone followUpAt = null solo si ahora mismo no es null. */
  clearFollowUpIfSet(dealId: string, organizationId: string): Promise<boolean>;
  /** Restaura followUpAt solo si ahora mismo es null. */
  restoreFollowUpIfNull(dealId: string, organizationId: string, value: Date | null): Promise<boolean>;
  createActivity(data: {
    type: "NOTA";
    description: string;
    dealId: string;
    organizationId: string;
    createdById: string | null;
  }): Promise<{ id: string }>;
  /** Borra la NOTA «Seguimiento hecho» si coincide y es posterior a createdAfter. */
  deleteDoneActivityIfRecent(args: {
    id: string;
    dealId: string;
    organizationId: string;
    description: string;
    createdAfter: Date;
  }): Promise<boolean>;
};

export async function completeFollowUp(
  deps: FollowUpDeps,
  input: { organizationId: string; dealId: string; userId: string | null; now: Date },
): Promise<{ ok: true; previousFollowUpAt: string | null; activityId: string } | { ok: false; status: 404 | 409 }> {
  const deal = await deps.findDeal(input.organizationId, input.dealId);
  if (!deal) return { ok: false, status: 404 };
  if (!deal.followUpAt) return { ok: false, status: 409 };

  // followUpNotifiedAt no se toca: deshacer no debe repetir el aviso de WhatsApp.
  // El clear condicional decide al ganador si dos peticiones llegan a la vez.
  const cleared = await deps.clearFollowUpIfSet(deal.id, input.organizationId);
  if (!cleared) return { ok: false, status: 409 };
  const activity = await deps.createActivity({
    type: "NOTA",
    description: FOLLOW_UP_DONE_TEXT,
    dealId: deal.id,
    organizationId: input.organizationId,
    createdById: input.userId,
  });
  return { ok: true, previousFollowUpAt: deal.followUpAt.toISOString(), activityId: activity.id };
}

/** Lanza UndoConflictError si la fecha se fija entre la lectura y la escritura: la transacción debe revertirse. */
export async function undoFollowUp(
  deps: FollowUpDeps,
  input: { organizationId: string; dealId: string; previousFollowUpAt: string | null; activityId: string; now: Date },
): Promise<{ ok: true } | { ok: false; status: 404 | 409 }> {
  const deal = await deps.findDeal(input.organizationId, input.dealId);
  if (!deal) return { ok: false, status: 404 };
  // No pisar una fecha nueva; se comprueba antes de borrar para no dejar cambios parciales.
  if (deal.followUpAt !== null) return { ok: false, status: 409 };

  const deleted = await deps.deleteDoneActivityIfRecent({
    id: input.activityId,
    dealId: input.dealId,
    organizationId: input.organizationId,
    description: FOLLOW_UP_DONE_TEXT,
    createdAfter: new Date(input.now.getTime() - UNDO_WINDOW_MS),
  });
  if (!deleted) return { ok: false, status: 404 };

  const restored = await deps.restoreFollowUpIfNull(
    deal.id,
    input.organizationId,
    input.previousFollowUpAt ? new Date(input.previousFollowUpAt) : null,
  );
  if (!restored) throw new UndoConflictError();
  return { ok: true };
}
