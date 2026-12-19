import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { jsonFromUnknownError } from "@/src/lib/api-db";
import type { Catalog, Ctx, ViewResult } from "@/src/lib/dashboard-views";
import { hasViewsSession, httpForViewError } from "@/src/lib/dashboard-views-http";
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
  if (!hasViewsSession(session)) return null;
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
  const mapped = httpForViewError(error);
  if (mapped) return jsonNoStore(mapped.body, mapped.status);
  const res = jsonFromUnknownError(error);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
