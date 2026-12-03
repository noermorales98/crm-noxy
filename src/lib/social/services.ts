import { sendEmail } from "@/src/lib/email";
import { QuotaService } from "./quota-service";
import { prismaQuotaStore } from "./quota-store.prisma";

const DEFAULT_MAX_BYTES = 8589934592; // 8 GB

export function quotaService(): QuotaService {
  return new QuotaService({
    store: prismaQuotaStore,
    sendEmail,
    maxBytes: Number(process.env.R2_MAX_BYTES) > 0 ? Number(process.env.R2_MAX_BYTES) : DEFAULT_MAX_BYTES,
    contactEmail: process.env.CONTACT_EMAIL ?? "info@noxy.digital",
  });
}
