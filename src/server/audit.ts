import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import type { ActorContext } from "./auth/context";

type AnyDb = PrismaClient | Prisma.TransactionClient;

export async function audit(
  db: AnyDb,
  ctx: Pick<ActorContext, "organizationId" | "userId" | "ipAddress" | "userAgent"> | null,
  entry: {
    action: string;
    entityType?: string;
    entityId?: string;
    before?: unknown;
    after?: unknown;
    organizationId?: string | null;
    actorId?: string | null;
  },
) {
  await db.auditLog.create({
    data: {
      // An explicit null means "no organization" (platform and sign-in events); "" never names one.
      organizationId: (entry.organizationId !== undefined ? entry.organizationId : ctx?.organizationId) || null,
      actorId: entry.actorId ?? ctx?.userId ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      before: entry.before === undefined ? undefined : (JSON.parse(JSON.stringify(entry.before)) as Prisma.InputJsonValue),
      after: entry.after === undefined ? undefined : (JSON.parse(JSON.stringify(entry.after)) as Prisma.InputJsonValue),
      ipAddress: ctx?.ipAddress ?? null,
      userAgent: ctx?.userAgent ?? null,
    },
  });
}
