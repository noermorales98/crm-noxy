import { ViewConflict } from "./dashboard-views-service.ts";
import { ViewError, nameErrorMessage, type NameError } from "./dashboard-views.ts";
import { isMissingSchemaError } from "./db-errors.ts";

export type ViewHttpError = { status: number; body: { error: string; code: string } };

/** Tabla de errores del servicio de vistas a HTTP; `null` si no es uno de ellos (lo resuelve quien llama). */
export function httpForViewError(error: unknown): ViewHttpError | null {
  if (error instanceof ViewError) {
    switch (error.code) {
      case "name":
        return {
          status: error.message === "duplicate" ? 409 : 400,
          body: { error: nameErrorMessage(error.message as NameError), code: "name" },
        };
      case "limit":
        return { status: 422, body: { error: "Llegaste al máximo de vistas", code: "limit" } };
      case "last":
        return { status: 422, body: { error: "No puedes borrar tu última vista", code: "last" } };
      case "not-restorable":
        return { status: 422, body: { error: "Esta vista no se puede restaurar", code: "not-restorable" } };
      case "not-found":
        return { status: 404, body: { error: "Vista no encontrada", code: "not-found" } };
    }
  }
  if (error instanceof ViewConflict) return { status: 409, body: { error: "Intenta de nuevo", code: "conflict" } };
  if (isMissingSchemaError(error)) {
    return { status: 503, body: { error: "Las vistas aún no están disponibles", code: "VIEWS_UNAVAILABLE" } };
  }
  return null;
}

/** La sesión sirve para vistas solo con usuario y organización actual. */
export function hasViewsSession<S extends { user?: { id?: string | null } | null; currentOrganizationId?: string | null }>(
  session: S | null | undefined,
): session is S & { user: { id: string }; currentOrganizationId: string } {
  return Boolean(session?.user?.id && session.currentOrganizationId);
}
