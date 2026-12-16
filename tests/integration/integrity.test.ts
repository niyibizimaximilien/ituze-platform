import { beforeEach, describe, expect, it } from "vitest";
import { db, resetDb } from "../helpers";
import { registerOwner } from "@/server/services/auth";
import { nextCode } from "@/server/sequence";
import { utcDate } from "@/server/domain/rent";

beforeEach(resetDb);

async function fixture() {
  const { organization: org } = await registerOwner({ fullName: "Owner", email: "o@ituze.rw", password: "Kigali2026", organizationName: "Org" });
  const property = await db.property.create({ data: { organizationId: org.id, code: "PRP-0001", name: "Green View" } });
  const unit = await db.unit.create({ data: { organizationId: org.id, propertyId: property.id, code: "UNT-0001", name: "A1", rentAmount: 500_000 } });
  const t1 = await db.tenant.create({ data: { organizationId: org.id, code: "TEN-0001", fullName: "Aisha Mwangi", phone: "+250788000001" } });
  const t2 = await db.tenant.create({ data: { organizationId: org.id, code: "TEN-0002", fullName: "Brian Otieno", phone: "+250788000002" } });
  return { org, property, unit, t1, t2 };
}

const lease = (f: Awaited<ReturnType<typeof fixture>>, tenantId: string, code: string, start: Date, end: Date, status: "ACTIVE" | "DRAFT" | "TERMINATED" = "ACTIVE") =>
  db.lease.create({
    data: { organizationId: f.org.id, code, tenantId, unitId: f.unit.id, propertyId: f.property.id, startDate: start, endDate: end, rentAmount: 500_000, status },
  });

describe("database rules", () => {
  it("never allows two live leases on one unit for overlapping dates", async () => {
    const f = await fixture();
    await lease(f, f.t1.id, "LSE-1", utcDate(2026, 0, 1), utcDate(2026, 11, 31));
    await expect(lease(f, f.t2.id, "LSE-2", utcDate(2026, 5, 1), utcDate(2027, 4, 31))).rejects.toThrow();
  });

  it("allows back-to-back leases, drafts and terminated history", async () => {
    const f = await fixture();
    await lease(f, f.t1.id, "LSE-1", utcDate(2025, 0, 1), utcDate(2025, 11, 31), "TERMINATED");
    await lease(f, f.t1.id, "LSE-2", utcDate(2026, 0, 1), utcDate(2026, 11, 31));
    await lease(f, f.t2.id, "LSE-3", utcDate(2027, 0, 1), utcDate(2027, 11, 31));
    await lease(f, f.t2.id, "LSE-4", utcDate(2026, 5, 1), utcDate(2026, 11, 31), "DRAFT");
    expect(await db.lease.count()).toBe(4);
  });

  it("rejects end dates before start dates and non-positive amounts", async () => {
    const f = await fixture();
    await expect(lease(f, f.t1.id, "LSE-1", utcDate(2026, 5, 1), utcDate(2026, 0, 1))).rejects.toThrow();
    const l = await lease(f, f.t1.id, "LSE-2", utcDate(2026, 0, 1), utcDate(2026, 11, 31));
    await expect(
      db.payment.create({ data: { organizationId: f.org.id, reference: "PAY-1", tenantId: f.t1.id, leaseId: l.id, amount: 0, method: "CASH", paidAt: new Date() } }),
    ).rejects.toThrow();
  });

  it("rejects the same mobile-money transaction recorded twice", async () => {
    const f = await fixture();
    const l = await lease(f, f.t1.id, "LSE-1", utcDate(2026, 0, 1), utcDate(2026, 11, 31));
    const base = { organizationId: f.org.id, tenantId: f.t1.id, leaseId: l.id, amount: 500_000, method: "MTN_MOMO" as const, transactionRef: "MP2611.1234", paidAt: new Date() };
    await db.payment.create({ data: { ...base, reference: "PAY-1" } });
    await expect(db.payment.create({ data: { ...base, reference: "PAY-2" } })).rejects.toThrow();
  });

  it("keeps audit rows append-only", async () => {
    await fixture();
    const row = await db.auditLog.findFirstOrThrow();
    await expect(db.auditLog.update({ where: { id: row.id }, data: { action: "x" } })).rejects.toThrow();
    await expect(db.auditLog.delete({ where: { id: row.id } })).rejects.toThrow();
  });

  it("hands out unique sequential codes under concurrency", async () => {
    const f = await fixture();
    const codes = await Promise.all(Array.from({ length: 10 }, () => db.$transaction((tx) => nextCode(tx, f.org.id, "payment", "PAY", 6))));
    expect(new Set(codes).size).toBe(10);
    expect(codes.sort()[0]).toBe("PAY-000001");
  });
});
