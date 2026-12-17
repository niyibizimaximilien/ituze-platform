import { beforeEach, describe, expect, it } from "vitest";
import { db, resetDb } from "../helpers";
import { DomainError, type ActorContext } from "@/server/auth/context";
import { buildActorContext, registerOwner } from "@/server/services/auth";
import { createProperty } from "@/server/services/properties";
import { createUnits } from "@/server/services/units";
import { createTenant } from "@/server/services/tenants";
import { approveLease, createLease, getLease, listLeases, renewLease, syncLeaseStatuses, terminateLease } from "@/server/services/leases";
import { dueList, getPayment, listPayments, paymentStats, recordPayment, rejectPayment, reversePayment, verifyPayment } from "@/server/services/payments";
import { getTenantArrears, listArrears, logFollowUp } from "@/server/services/arrears";
import { addDays, kigaliToday } from "@/lib/dates";

beforeEach(resetDb);

async function owner(): Promise<ActorContext> {
  const { user, organization } = await registerOwner({ fullName: "Owner", email: "o@ituze.rw", password: "Kigali2026", organizationName: "Org" });
  return (await buildActorContext(user.id, organization.id))!;
}

/** Owner, one property with two vacant units, and a prospect tenant. */
async function setup() {
  const ctx = await owner();
  const p = await createProperty(ctx, { name: "Green View", address: "Kigali" });
  const [u1, u2] = await createUnits(ctx, p.id, { name: "A", rentAmount: 400_000, status: "AVAILABLE" }, 2);
  const tenant = await createTenant(ctx, { fullName: "Aisha Mwangi", phone: "+250788000001" });
  return { ctx, p, u1, u2, tenant };
}

const today = () => kigaliToday();

describe("leases", () => {
  it("creates an active lease with a 12-month schedule and occupies the unit", async () => {
    const { ctx, u1, tenant } = await setup();
    const lease = (await createLease(ctx, { tenantId: tenant.id, unitId: u1.id, startDate: today(), rentAmount: 400_000, depositAmount: 400_000 }))!;
    expect(lease.status).toBe("ACTIVE");
    expect(lease.code).toMatch(/^LSE-\d{4}$/);
    const d = await getLease(ctx, lease.id);
    expect(d.schedules).toHaveLength(12);
    expect(d.lease.depositStatus).toBe("HELD");
    expect((await db.unit.findUniqueOrThrow({ where: { id: u1.id } })).status).toBe("OCCUPIED");
    expect((await db.tenant.findUniqueOrThrow({ where: { id: tenant.id } })).status).toBe("ACTIVE");
  });

  it("refuses a second lease on an occupied unit", async () => {
    const { ctx, u1, tenant } = await setup();
    await createLease(ctx, { tenantId: tenant.id, unitId: u1.id, startDate: today(), rentAmount: 400_000 });
    const other = await createTenant(ctx, { fullName: "Brian Otieno", phone: "+250788000002" });
    await expect(createLease(ctx, { tenantId: other.id, unitId: u1.id, startDate: today(), rentAmount: 400_000 })).rejects.toThrow(DomainError);
  });

  it("leases from staff without approval wait as pending and hold the unit", async () => {
    const { ctx, u1, tenant } = await setup();
    const clerk = { ...ctx, permissions: new Set([...ctx.permissions].filter((x) => x !== "leases.approve")) } as ActorContext;
    const lease = (await createLease(clerk, { tenantId: tenant.id, unitId: u1.id, startDate: today(), rentAmount: 400_000 }))!;
    expect(lease.status).toBe("PENDING_APPROVAL");
    expect(await db.rentSchedule.count({ where: { leaseId: lease.id } })).toBe(0);
    expect((await db.unit.findUniqueOrThrow({ where: { id: u1.id } })).status).toBe("RESERVED");
    expect((await listLeases(ctx, { tab: "pending" })).leases).toHaveLength(1);
    await approveLease(ctx, lease.id);
    expect(await db.rentSchedule.count({ where: { leaseId: lease.id } })).toBe(12);
    expect((await db.unit.findUniqueOrThrow({ where: { id: u1.id } })).status).toBe("OCCUPIED");
  });

  it("renews from the day after the old lease ends; the old one closes as RENEWED once it ends", async () => {
    const { ctx, u1, tenant } = await setup();
    const start = addDays(today(), -360);
    const old = (await createLease(ctx, { tenantId: tenant.id, unitId: u1.id, startDate: start, endDate: addDays(today(), 10), rentAmount: 400_000 }))!;
    const listed = await listLeases(ctx, { tab: "expiring" });
    expect(listed.leases.map((l) => l.id)).toContain(old.id);
    const renewed = (await renewLease(ctx, old.id, { endDate: addDays(today(), 375), rentAmount: 450_000 }))!;
    expect(renewed.startDate.toISOString()).toBe(addDays(today(), 11).toISOString());
    expect(renewed.renewedFromId).toBe(old.id);
    expect((await db.lease.findUniqueOrThrow({ where: { id: old.id } })).status).toBe("ACTIVE");
    await expect(renewLease(ctx, old.id, { endDate: addDays(today(), 400), rentAmount: 1 })).rejects.toThrow(/already been renewed/);

    // Pretend the old lease ended yesterday.
    await db.lease.update({ where: { id: old.id }, data: { endDate: addDays(today(), -1) } });
    await syncLeaseStatuses(ctx.organizationId, true);
    expect((await db.lease.findUniqueOrThrow({ where: { id: old.id } })).status).toBe("RENEWED");
    expect((await db.unit.findUniqueOrThrow({ where: { id: u1.id } })).status).toBe("OCCUPIED");
  });

  it("expires ended leases and frees the unit", async () => {
    const { ctx, u1, tenant } = await setup();
    const lease = (await createLease(ctx, { tenantId: tenant.id, unitId: u1.id, startDate: addDays(today(), -100), endDate: addDays(today(), -1), rentAmount: 400_000 }))!;
    await syncLeaseStatuses(ctx.organizationId, true);
    expect((await db.lease.findUniqueOrThrow({ where: { id: lease.id } })).status).toBe("EXPIRED");
    expect((await db.unit.findUniqueOrThrow({ where: { id: u1.id } })).status).toBe("AVAILABLE");
    expect((await db.tenant.findUniqueOrThrow({ where: { id: tenant.id } })).status).toBe("FORMER");
  });

  it("terminating cancels future unpaid rent, keeps what's owed and frees the unit", async () => {
    const { ctx, u1, tenant } = await setup();
    const lease = (await createLease(ctx, { tenantId: tenant.id, unitId: u1.id, startDate: addDays(today(), -45), rentAmount: 400_000, depositAmount: 400_000 }))!;
    await terminateLease(ctx, lease.id, { date: today(), reason: "Relocating", depositStatus: "REFUNDED" });
    const d = await getLease(ctx, lease.id);
    expect(d.lease.status).toBe("TERMINATED");
    expect(d.lease.depositStatus).toBe("REFUNDED");
    expect(d.schedules.filter((s) => s.status !== "CANCELLED")).toHaveLength(2);
    expect(d.owing).toBe(800_000);
    expect((await db.unit.findUniqueOrThrow({ where: { id: u1.id } })).status).toBe("AVAILABLE");
  });
});

describe("payments", () => {
  async function withLease(startDaysAgo = 70) {
    const s = await setup();
    const lease = (await createLease(s.ctx, { tenantId: s.tenant.id, unitId: s.u1.id, startDate: addDays(today(), -startDaysAgo), rentAmount: 400_000 }))!;
    return { ...s, lease };
  }
  const pay = (leaseId: string, amount: number, extra: Partial<Parameters<typeof recordPayment>[1]> = {}) =>
    ({ leaseId, amount, method: "CASH" as const, paidAt: new Date(), ...extra });

  it("applies a payment oldest-first, issues a receipt and audits it", async () => {
    const { ctx, lease } = await withLease();
    const p = await recordPayment(ctx, pay(lease.id, 600_000));
    const d = await getPayment(ctx, p.id);
    expect(d.payment.status).toBe("COMPLETED");
    expect(d.payment.reference).toMatch(/^PAY-\d{6}$/);
    expect(d.payment.receipt?.number).toMatch(/^RCPT-\d{6}$/);
    expect(d.payment.allocations.map((a) => a.amount)).toEqual([400_000, 200_000]);
    expect(d.outstanding).toBe(600_000); // three periods due (1.2M) less 600k
  });

  it("fills the chosen billing period first", async () => {
    const { ctx, lease } = await withLease();
    const second = (await getLease(ctx, lease.id)).schedules[1];
    const p = await recordPayment(ctx, pay(lease.id, 500_000, { scheduleId: second.id }));
    const d = await getPayment(ctx, p.id);
    expect(d.payment.allocations[0]).toMatchObject({ amount: 100_000 });
    expect(d.payment.allocations.find((a) => a.schedule.id === second.id)?.amount).toBe(400_000);
  });

  it("refuses more than the lease owes, duplicates, future dates and missing MoMo IDs", async () => {
    const { ctx, lease } = await withLease(0);
    await expect(recordPayment(ctx, pay(lease.id, 400_000 * 12 + 1))).rejects.toThrow(/more than this lease still owes/);
    await expect(recordPayment(ctx, pay(lease.id, 1000, { method: "MTN_MOMO" }))).rejects.toThrow(/transaction ID/);
    await recordPayment(ctx, pay(lease.id, 1000, { method: "MTN_MOMO", transactionRef: "TX1" }));
    await expect(recordPayment(ctx, pay(lease.id, 1000, { method: "MTN_MOMO", transactionRef: "TX1" }))).rejects.toThrow(/already been recorded/);
    await expect(recordPayment(ctx, pay(lease.id, 1000, { paidAt: addDays(new Date(), 3) }))).rejects.toThrow(/future/);
  });

  it("a double submit with the same key records once", async () => {
    const { ctx, lease } = await withLease();
    const a = await recordPayment(ctx, pay(lease.id, 100_000, { idempotencyKey: "k1" }));
    const b = await recordPayment(ctx, pay(lease.id, 100_000, { idempotencyKey: "k1" }));
    expect(b.id).toBe(a.id);
    expect(await db.payment.count()).toBe(1);
  });

  it("pending payments touch nothing until verified; rejection leaves rent owed", async () => {
    const { ctx, lease } = await withLease();
    const clerk = { ...ctx, permissions: new Set([...ctx.permissions].filter((x) => x !== "payments.verify")) } as ActorContext;
    const p = await recordPayment(clerk, pay(lease.id, 400_000));
    expect((await getPayment(ctx, p.id)).payment.status).toBe("PENDING");
    expect((await getLease(ctx, lease.id)).totals.paid).toBe(0);
    expect((await paymentStats(ctx)).pendingCount).toBe(1);
    await verifyPayment(ctx, p.id);
    expect((await getLease(ctx, lease.id)).totals.paid).toBe(400_000);

    const q = await recordPayment(clerk, pay(lease.id, 400_000));
    await rejectPayment(ctx, q.id, "Never arrived");
    expect((await getPayment(ctx, q.id)).payment.status).toBe("FAILED");
    expect((await getLease(ctx, lease.id)).totals.paid).toBe(400_000);
  });

  it("reversal makes the rent owed again and voids the receipt", async () => {
    const { ctx, lease } = await withLease();
    const p = await recordPayment(ctx, pay(lease.id, 800_000));
    const before = (await getLease(ctx, lease.id)).owing;
    await reversePayment(ctx, p.id, "Wrong tenant");
    const d = await getPayment(ctx, p.id);
    expect(d.payment.status).toBe("REVERSED");
    expect(d.payment.receipt?.voidedAt).not.toBeNull();
    expect((await getLease(ctx, lease.id)).owing).toBe(before + 800_000);
    expect((await listPayments(ctx, { status: "REVERSED" })).total).toBe(1);
    await expect(reversePayment(ctx, p.id, "again")).rejects.toThrow(/Only completed/);
  });
});

describe("arrears", () => {
  it("lists tenants past grace with ageing and logs follow-ups and promises", async () => {
    const { ctx, u1, tenant } = await setup();
    const lease = (await createLease(ctx, { tenantId: tenant.id, unitId: u1.id, startDate: addDays(today(), -40), rentAmount: 400_000, gracePeriodDays: 5 }))!;
    const { rows, summary } = await listArrears(ctx);
    // Period 1 (40 days ago) is overdue; period 2 (~10 days ago) is past 5 grace days too.
    expect(rows).toHaveLength(1);
    expect(rows[0].amount).toBe(800_000);
    expect(rows[0].bucket).toBe("31-60");
    expect(summary.total).toBe(800_000);
    expect((await dueList(ctx, { overdueOnly: true }))[0].balance).toBe(800_000);

    await expect(logFollowUp(ctx, { tenantId: tenant.id, type: "CALL" })).rejects.toThrow(/note/);
    await logFollowUp(ctx, { tenantId: tenant.id, leaseId: lease.id, type: "PROMISE_TO_PAY", promisedAmount: 400_000, promisedDate: addDays(today(), 3) });
    const t = await getTenantArrears(ctx, tenant.id);
    expect(t.overdueTotal).toBe(800_000);
    expect(t.followUps[0].type).toBe("PROMISE_TO_PAY");
    expect((await listArrears(ctx)).summary.promises).toBe(1);

    await recordPayment(ctx, { leaseId: lease.id, amount: 800_000, method: "CASH", paidAt: new Date() });
    expect((await listArrears(ctx)).rows).toHaveLength(0);
  });
});
