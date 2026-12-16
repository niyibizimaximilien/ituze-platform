import type { Prisma } from "@/generated/prisma/client";

/**
 * Next human-readable reference for an organization, e.g. PRP-0003.
 * Atomic: the upsert row-locks the counter, so concurrent callers never get
 * the same number. Call inside the transaction that creates the record.
 */
export async function nextCode(
  tx: Prisma.TransactionClient,
  organizationId: string,
  key: string,
  prefix: string,
  pad = 4,
): Promise<string> {
  const rows = await tx.$queryRaw<{ value: number }[]>`
    INSERT INTO "Sequence" ("organizationId", "key", "value") VALUES (${organizationId}, ${key}, 1)
    ON CONFLICT ("organizationId", "key") DO UPDATE SET "value" = "Sequence"."value" + 1
    RETURNING "value"`;
  return `${prefix}-${String(rows[0].value).padStart(pad, "0")}`;
}
