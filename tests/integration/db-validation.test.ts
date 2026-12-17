import { beforeEach, describe, expect, it } from "vitest";
import { db, resetDb } from "../helpers";
import type { ActorContext } from "@/server/auth/context";
import { buildActorContext, registerOwner } from "@/server/services/auth";
import { createProperty } from "@/server/services/properties";
import { createUnits } from "@/server/services/units";
import { createTenant } from "@/server/services/tenants";
import { createLease, renewLease, terminateLease } from "@/server/services/leases";
import { recordPayment, rejectPayment, reversePayment, verifyPayment } from "@/server/services/payments";
import { createExpense, listCategories } from "@/server/services/expenses";
import { createRequest } from "@/server/services/maintenance";
import { INTEGRITY_CHECKS } from "@/server/integrity-checks";
import { addDays, kigaliToday } from "@/lib/dates";

beforeEach(resetDb);

async function failing() {
  const out: Record<string, number> = {};
  for (const c of INTEGRITY_CHECKS) {
    const rows = await db.$queryRawUnsafe<unknown[]>(`SELECT * FROM (${c.sql}) q LIMIT 20`);
    if (rows.length) out[c.key] = rows.length;
  }
  return out;
}

/** Two organizations doing everything the edge-case list in the brief asks about. */
async function busyDatabase() {
  const orgs: ActorContext[] = [];
  for (const n of [1, 2]) {
    const { user, organization } = await registerOwner({ fullName: `Owner ${n}`, email: `o${n}@ituze.rw`, password: "Kigali2026", organizationName: `Org ${n}` });
    orgs.push((await buildActorContext(user.id, organization.id))!);
  }
  const today = kigaliToday();
  for (const ctx of orgs) {
    const p = await createProperty(ctx, { name: "Green View", address: "Kigali" });
    const [u1, u2, u3] = await createUnits(ctx, p.id, { name: "A", rentAmount: 400_000, status: "AVAILABLE" }, 3);
    const t1 = await createTenant(ctx, { fullName: "Aisha", phone: "+250788000001" });
    const t2 = await createTenant(ctx, { fullName: "Brian", phone: "+250788000002" });
    const t3 = await createTenant(ctx, { fullName: "Chantal", phone: "+250788000003" });
    const l1 = (await createLease(ctx, { tenantId: t1.id, unitId: u1.id, startDate: addDays(today, -90), rentAmount: 400_000 }))!;
    const l2 = (await createLease(ctx, { tenantId: t2.id, unitId: u2.id, startDate: addDays(today, -30), rentAmount: 400_000 }))!;
    const l3 = (await createLease(ctx, { tenantId: t3.id, unitId: u3.id, startDate: addDays(today, -300), endDate: addDays(today, 30), rentAmount: 400_000 }))!;
    const clerk = { ...ctx, permissions: new Set([...ctx.permissions].filter((x) => x !== "payments.verify")) } as ActorContext;
    // partial, multi-period, pending → verified, rejected, reversed
    await recordPayment(ctx, { leaseId: l1.id, amount: 150_000, method: "CASH", paidAt: new Date() });
    await recordPayment(ctx, { leaseId: l1.id, amount: 1_000_000, method: "MTN_MOMO", transactionRef: `MP-${ctx.organizationId}-1`, paidAt: new Date() });
    const pending = await recordPayment(clerk, { leaseId: l2.id, amount: 400_000, method: "CASH", paidAt: new Date() });
    await verifyPayment(ctx, pending.id);
    const bad = await recordPayment(clerk, { leaseId: l2.id, amount: 400_000, method: "CASH", paidAt: new Date() });
    await rejectPayment(ctx, bad.id, "Never arrived");
    const wrong = await recordPayment(ctx, { leaseId: l3.id, amount: 800_000, method: "BANK_TRANSFER", transactionRef: `BK-${ctx.organizationId}`, paidAt: new Date() });
    await reversePayment(ctx, wrong.id, "Wrong tenant");
    // renewal and early move-out
    await renewLease(ctx, l3.id, { endDate: addDays(today, 400), rentAmount: 450_000 });
    await terminateLease(ctx, l2.id, { date: today, reason: "Relocating", depositStatus: "REFUNDED" });
    // repair with an expense
    const r = await createRequest(ctx, { propertyId: p.id, unitId: u1.id, title: "Leak", category: "plumbing", priority: "HIGH" });
    const cat = (await listCategories(ctx))[0];
    await createExpense(ctx, { title: "Plumber", categoryId: cat.id, amount: 50_000, paidAt: today, propertyId: p.id, maintenanceRequestId: r.id } as never);
  }
  return orgs;
}

describe("database validation (npm run db:check)", () => {
  it("finds nothing wrong after partial, multi-period, rejected and reversed payments, renewals and move-outs", async () => {
    await busyDatabase();
    expect(await failing()).toEqual({});
  });

  it("catches a rent period whose paid amount was changed by hand", async () => {
    await busyDatabase();
    const s = await db.rentSchedule.findFirstOrThrow({ where: { amountPaid: { gt: 0 } } });
    await db.rentSchedule.update({ where: { id: s.id }, data: { amountPaid: s.amountPaid - 1 } });
    expect(await failing()).toHaveProperty("schedule_paid_mismatch");
  });

  it("catches a completed payment that lost its receipt, and a unit wrongly freed", async () => {
    await busyDatabase();
    const p = await db.payment.findFirstOrThrow({ where: { status: "COMPLETED" } });
    await db.receipt.update({ where: { paymentId: p.id }, data: { voidedAt: new Date() } });
    const lease = await db.lease.findFirstOrThrow({ where: { status: "ACTIVE", startDate: { lte: kigaliToday() } } });
    await db.unit.update({ where: { id: lease.unitId }, data: { status: "AVAILABLE" } });
    const f = await failing();
    expect(f).toHaveProperty("completed_without_receipt");
    expect(f).toHaveProperty("active_lease_on_free_unit");
  });

  it("catches a lease pointing at another organization's unit", async () => {
    const [a, b] = await busyDatabase();
    const otherUnit = await db.unit.findFirstOrThrow({ where: { organizationId: b.organizationId } });
    const lease = await db.lease.findFirstOrThrow({ where: { organizationId: a.organizationId, status: "DRAFT" } }).catch(() => null);
    const target = lease ?? (await db.lease.findFirstOrThrow({ where: { organizationId: a.organizationId, status: "TERMINATED" } }));
    await db.$executeRaw`UPDATE "Lease" SET "unitId" = ${otherUnit.id} WHERE id = ${target.id}`;
    expect(await failing()).toHaveProperty("lease_cross_org");
  });
});
