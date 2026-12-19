import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import { isMissingSchemaError } from "@/src/lib/db-errors";
import { nameErrorMessage, ViewError, type Catalog, type Ctx, type NameError, type ViewResult } from "@/src/lib/dashboard-views";
import { createPrismaViewStore } from "@/src/lib/dashboard-views-store";
import type { ViewStore } from "@/src/lib/dashboard-views-service";
import { WIDGET_MAP, DEFAULT_WIDGETS } from "@/src/lib/dashboardWidgets";
import { TAB_MAP, DEFAULT_TABS } from "@/src/lib/dashboardTabs";

const NO_STORE = { "Cache-Control": "no-store" } as const;

export const viewsCatalog: Catalog = {
  widgetIds: new Set(Object.keys(WIDGET_MAP)),
  tabIds: new Set(Object.keys(TAB_MAP)),
  defaultWidgets: DEFAULT_WIDGETS,
  defaultTabs: DEFAULT_TABS,
};

export function jsonNoStore(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

/** Sesión + organización de la sesión (nunca del cuerpo). `null` si no hay sesión. */
export async function viewsContext(): Promise<{ ctx: Ctx; store: ViewStore } | null> {
  const session = await auth();
  if (!session?.user?.id || !session.currentOrganizationId) return null;
  return {
    ctx: { userId: session.user.id, orgId: session.currentOrganizationId, catalog: viewsCatalog },
    store: createPrismaViewStore(),
  };
}

export function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE });
}

export function invalidBody() {
  return NextResponse.json({ error: "Cuerpo inválido" }, { status: 400, headers: NO_STORE });
}

export function ok(result: ViewResult, status = 200) {
  return jsonNoStore(result, status);
}

/** Traduce los errores del servicio a códigos HTTP; el resto va a `jsonFromUnknownError`. */
export function respondError(error: unknown) {
  if (error instanceof ViewError) {
    switch (error.code) {
      case "name":
        if (error.message === "duplicate") {
          return jsonNoStore({ error: nameErrorMessage("duplicate"), code: "name" }, 409);
        }
        return jsonNoStore({ error: nameErrorMessage(error.message as NameError), code: "name" }, 400);
      case "limit":
        return jsonNoStore({ error: "Llegaste al máximo de vistas", code: "limit" }, 422);
      case "last":
        return jsonNoStore({ error: "No puedes borrar tu última vista", code: "last" }, 422);
      case "not-restorable":
        return jsonNoStore({ error: "Esta vista no se puede restaurar", code: "not-restorable" }, 422);
      case "not-found":
        return jsonNoStore({ error: "Vista no encontrada", code: "not-found" }, 404);
    }
  }
  if (isMissingSchemaError(error)) {
    return jsonNoStore({ error: "Las vistas aún no están disponibles", code: "VIEWS_UNAVAILABLE" }, 503);
  }
  const res = jsonFromUnknownError(error);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
