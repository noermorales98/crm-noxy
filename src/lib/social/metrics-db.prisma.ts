import { prisma } from "@/src/lib/db";
import { createPrismaMetricsDb } from "./metrics-db.factory";
import type { MetricsDb } from "./metrics-collector";

export const prismaMetricsDb: MetricsDb = createPrismaMetricsDb(prisma);
