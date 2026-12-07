import { prisma } from "@/src/lib/db";
import { createPrismaAccessDb } from "./access-db.factory";
import type { AccessDb } from "./access-check";

export const prismaAccessDb: AccessDb = createPrismaAccessDb(prisma);
