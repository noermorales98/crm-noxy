import type { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { isMissingSchemaError } from "@/src/lib/db-errors";
import { MAX_VIEWS, type NewRow, type ViewRow } from "@/src/lib/dashboard-views";
import { ViewConflict, type ViewStore } from "@/src/lib/dashboard-views-service";

type Client = Prisma.TransactionClient;

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

function build(db: Client, root: boolean): ViewStore {
  const store: ViewStore = {
    async transaction(fn) {
      if (!root) return fn(store);
      return prisma.$transaction(async (tx) => fn(build(tx, false)), { isolationLevel: "ReadCommitted" });
    },
    async lock(userId, orgId, fallback) {
      const where = { userId_organizationId: { userId, organizationId: orgId } };
      const ensure = () =>
        db.dashboardPreference.upsert({
          where,
          update: {},
          create: { userId, organizationId: orgId, widgets: fallback.widgets, tabs: fallback.tabs },
          select: { id: true },
        });
      try {
        await ensure();
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        await ensure();
      }
      await db.$queryRaw`SELECT id FROM DashboardPreference WHERE userId = ${userId} AND organizationId = ${orgId} FOR UPDATE`;
    },
    async list(userId, orgId): Promise<ViewRow[]> {
      return db.dashboardView.findMany({
        where: { userId, organizationId: orgId },
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        take: MAX_VIEWS,
        select: { id: true, name: true, preset: true, widgets: true, tabs: true, position: true },
      });
    },
    async legacy(userId, orgId) {
      const where = { userId_organizationId: { userId, organizationId: orgId } };
      const pref = await db.dashboardPreference.findUnique({ where, select: { widgets: true, tabs: true } });
      if (!pref) return null;
      // Consulta aparte: si la columna aún no existe (P2021/P2022) el diseño antiguo se sigue leyendo.
      let activeViewId: string | null = null;
      try {
        const active = await db.dashboardPreference.findUnique({ where, select: { activeViewId: true } });
        activeViewId = active?.activeViewId ?? null;
      } catch (error) {
        if (!isMissingSchemaError(error)) throw error;
      }
      return { widgets: pref.widgets, tabs: pref.tabs, activeViewId };
    },
    async activeViewId(userId, orgId) {
      try {
        const active = await db.dashboardPreference.findUnique({
          where: { userId_organizationId: { userId, organizationId: orgId } },
          select: { activeViewId: true },
        });
        return active?.activeViewId ?? null;
      } catch (error) {
        if (!isMissingSchemaError(error)) throw error;
        return null;
      }
    },
    async insertMany(userId, orgId, rows: NewRow[]) {
      try {
        await db.dashboardView.createMany({
          data: rows.map((r) => ({ ...r, userId, organizationId: orgId })),
        });
      } catch (error) {
        if (isUniqueViolation(error)) throw new ViewConflict();
        throw error;
      }
    },
    async update(userId, orgId, id, patch) {
      try {
        const res = await db.dashboardView.updateMany({ where: { id, userId, organizationId: orgId }, data: patch });
        return res.count;
      } catch (error) {
        if (isUniqueViolation(error)) throw new ViewConflict();
        throw error;
      }
    },
    async remove(userId, orgId, id) {
      const res = await db.dashboardView.deleteMany({ where: { id, userId, organizationId: orgId } });
      return res.count;
    },
    async setActive(userId, orgId, id, fallback) {
      try {
        await db.dashboardPreference.upsert({
          where: { userId_organizationId: { userId, organizationId: orgId } },
          update: { activeViewId: id },
          create: { userId, organizationId: orgId, widgets: fallback.widgets, tabs: fallback.tabs, activeViewId: id },
          select: { id: true },
        });
      } catch (error) {
        if (isUniqueViolation(error)) throw new ViewConflict();
        throw error;
      }
    },
  };
  return store;
}

export function createPrismaViewStore(): ViewStore {
  return build(prisma, true);
}
