import { beforeEach, describe, expect, it } from "vitest";
import { db, resetDb } from "../helpers";
import { DomainError, ForbiddenError, type ActorContext } from "@/server/auth/context";
import { buildActorContext, registerOwner } from "@/server/services/auth";
import { createProperty } from "@/server/services/properties";
import { createUnits } from "@/server/services/units";
import { createTenant } from "@/server/services/tenants";
import { createLease } from "@/server/services/leases";
import { recordPayment } from "@/server/services/payments";
import { assignTechnician, createRequest, getRequest, listRequests, updateStatus } from "@/server/services/maintenance";
import { createExpense, decideExpense, expenseStats, listCategories, listExpenses, updateExpense } from "@/server/services/expenses";
import { financialReport, parsePeriod, reportLedgers } from "@/server/services/reports";
import { reportPdf, reportXlsx } from "@/server/report-export";
import { kigaliToday } from "@/lib/dates";

beforeEach(resetDb);

async function setup() {
  const { user, organization } = await registerOwner({ fullName: "Owner", email: "o@ituze.rw", password: "Kigali2026", organizationName: "Org" });
  const ctx = (await buildActorContext(user.id, organization.id))!;
  const p = await createProperty(ctx, { name: "Green View", address: "Kigali" });
  const [u1, u2] = await createUnits(ctx, p.id, { name: "A", rentAmount: 400_000, status: "AVAILABLE" }, 2);
  return { ctx, p, u1, u2 };
}

/** A staff member with one of the organization's system roles. */
async function staff(ctx: ActorContext, roleKey: string, email: string): Promise<{ ctx: ActorContext; membershipId: string }> {
  const role = await db.role.findFirstOrThrow({ where: { organizationId: ctx.organizationId, key: roleKey } });
  const user = await db.user.create({ data: { email, fullName: email.split("@")[0], passwordHash: "x" } });
  const m = await db.membership.create({ data: { organizationId: ctx.organizationId, userId: user.id, roleId: role.id } });
  return { ctx: (await buildActorContext(user.id, ctx.organizationId))!, membershipId: m.id };
}

const withoutPerm = (ctx: ActorContext, ...keys: string[]) => ({ ...ctx, permissions: new Set([...ctx.permissions].filter((k) => !keys.includes(k))) }) as ActorContext;

describe("maintenance", () => {
  it("logs, assigns, completes and books the cost as an approved expense", async () => {
    const { ctx, p, u1 } = await setup();
    const r = await createRequest(ctx, { propertyId: p.id, unitId: u1.id, title: "Leaking tap", category: "plumbing", priority: "HIGH" });
    expect(r.code).toMatch(/^MR-\d{4}$/);
    expect(r.status).toBe("SUBMITTED");
    const tech = await staff(ctx, "maintenance", "tech@ituze.rw");
    await assignTechnician(ctx, r.id, tech.membershipId);
    expect((await db.maintenanceRequest.findUniqueOrThrow({ where: { id: r.id } })).status).toBe("ASSIGNED");

    // The technician sees only their jobs and can start / finish them.
    expect((await listRequests(tech.ctx)).rows.map((x) => x.id)).toEqual([r.id]);
    await updateStatus(tech.ctx, r.id, { to: "IN_PROGRESS" });
    await expect(updateStatus(tech.ctx, r.id, { to: "COMPLETED" })).rejects.toThrow(/cost/);
    await updateStatus(ctx, r.id, { to: "COMPLETED", actualCost: 85_000, recordExpense: true, vendor: "Kigali Plumbers" });

    const d = await getRequest(ctx, r.id);
    expect(d.request.status).toBe("COMPLETED");
    expect(d.request.actualCost).toBe(85_000);
    expect(d.request.expenses).toHaveLength(1);
    expect(d.request.expenses[0].status).toBe("APPROVED");
    expect(d.timeline.map((u) => u.toStatus)).toEqual(["SUBMITTED", "ASSIGNED", "IN_PROGRESS", "COMPLETED"]);

    // Reopening and completing again doesn't book the cost twice.
    await updateStatus(ctx, r.id, { to: "IN_PROGRESS" });
    await updateStatus(ctx, r.id, { to: "COMPLETED", actualCost: 85_000, recordExpense: true });
    expect(await db.expense.count({ where: { maintenanceRequestId: r.id } })).toBe(1);
  });

  it("refuses illegal moves and lets only managers reject", async () => {
    const { ctx, p } = await setup();
    const r = await createRequest(ctx, { propertyId: p.id, title: "Gate lock", category: "locks", priority: "LOW" });
    await expect(updateStatus(ctx, r.id, { to: "COMPLETED", actualCost: 1 })).rejects.toThrow(DomainError);
    await expect(updateStatus(ctx, r.id, { to: "REJECTED" })).rejects.toThrow(/why/i);
    const tech = await staff(ctx, "maintenance", "tech@ituze.rw");
    await expect(updateStatus(tech.ctx, r.id, { to: "REJECTED", rejectedReason: "no" })).rejects.toThrow();
    await updateStatus(ctx, r.id, { to: "REJECTED", rejectedReason: "Tenant fixed it" });
    expect((await listRequests(ctx, { tab: "done" })).rows).toHaveLength(1);
  });

  it("a technician can't open a job assigned to someone else", async () => {
    const { ctx, p } = await setup();
    const r = await createRequest(ctx, { propertyId: p.id, title: "Paint", category: "painting", priority: "MEDIUM" });
    const a = await staff(ctx, "maintenance", "a@ituze.rw");
    const b = await staff(ctx, "maintenance", "b@ituze.rw");
    await assignTechnician(ctx, r.id, a.membershipId);
    await expect(getRequest(b.ctx, r.id)).rejects.toThrow();
    await expect(updateStatus(b.ctx, r.id, { to: "IN_PROGRESS" })).rejects.toThrow();
  });
});

describe("expenses", () => {
  it("approvers' expenses count at once; others wait for approval", async () => {
    const { ctx, p } = await setup();
    const cats = await listCategories(ctx);
    const util = cats.find((c) => c.key === "utilities")!;
    const today = kigaliToday();
    const a = await createExpense(ctx, { title: "Electricity", categoryId: util.id, amount: 120_000, paidAt: today, propertyId: p.id });
    expect(a.code).toMatch(/^EXP-\d{4}$/);
    expect(a.status).toBe("APPROVED");

    const clerk = withoutPerm(ctx, "expenses.approve");
    const b = await createExpense(clerk, { title: "Cleaning", categoryId: cats.find((c) => c.key === "cleaning")!.id, amount: 30_000, paidAt: today });
    expect(b.status).toBe("PENDING");
    await updateExpense(clerk, b.id, { title: "Cleaning (May)", categoryId: b.categoryId, amount: 35_000, paidAt: today });

    let stats = await expenseStats(ctx);
    expect(stats.thisMonth).toBe(120_000);
    expect(stats.pendingAmount).toBe(35_000);
    await expect(decideExpense(clerk, b.id, "APPROVED")).rejects.toThrow(ForbiddenError);
    await expect(decideExpense(ctx, b.id, "REJECTED")).rejects.toThrow(/reason/i);
    await decideExpense(ctx, b.id, "APPROVED");
    await expect(decideExpense(ctx, b.id, "APPROVED")).rejects.toThrow(/already/);
    await expect(updateExpense(clerk, b.id, { title: "x", categoryId: b.categoryId, amount: 1, paidAt: today })).rejects.toThrow();
    stats = await expenseStats(ctx);
    expect(stats.thisMonth).toBe(155_000);

    await decideExpense(ctx, a.id, "VOID", "Recorded twice");
    expect((await expenseStats(ctx)).thisMonth).toBe(35_000);
    const list = await listExpenses(ctx, { status: "VOID" });
    expect(list.items.map((x) => x.id)).toEqual([a.id]);
  });

  it("refuses a zero amount and a unit from another property", async () => {
    const { ctx, p } = await setup();
    const other = await createProperty(ctx, { name: "Lake View", address: "Kigali" });
    const [ou] = await createUnits(ctx, other.id, { name: "B", rentAmount: 1, status: "AVAILABLE" }, 1);
    const cat = (await listCategories(ctx))[0];
    await expect(createExpense(ctx, { title: "x", categoryId: cat.id, amount: 0, paidAt: kigaliToday() })).rejects.toThrow(DomainError);
    await expect(createExpense(ctx, { title: "x", categoryId: cat.id, amount: 10, paidAt: kigaliToday(), propertyId: p.id, unitId: ou.id })).rejects.toThrow(DomainError);
  });
});

describe("reports", () => {
  it("totals match the payments and approved expenses behind them, and export", async () => {
    const { ctx, p, u1 } = await setup();
    const tenant = await createTenant(ctx, { fullName: "Aisha Mwangi", phone: "+250788000001" });
    const lease = (await createLease(ctx, { tenantId: tenant.id, unitId: u1.id, startDate: kigaliToday(), rentAmount: 400_000 }))!;
    await recordPayment(ctx, { leaseId: lease.id, amount: 400_000, method: "CASH", paidAt: new Date() });
    const cat = (await listCategories(ctx)).find((c) => c.key === "security")!;
    await createExpense(ctx, { title: "Guard", categoryId: cat.id, amount: 150_000, paidAt: kigaliToday(), propertyId: p.id });
    await createExpense(withoutPerm(ctx, "expenses.approve"), { title: "Pending", categoryId: cat.id, amount: 999_000, paidAt: kigaliToday() });

    const period = parsePeriod({ range: "month" });
    const r = await financialReport(ctx, period);
    expect(r.totals.collected).toBe(400_000);
    expect(r.totals.expenses).toBe(150_000);
    expect(r.totals.net).toBe(250_000);
    expect(r.totals.rentDue).toBe(400_000);
    expect(r.totals.collectionRate).toBe(100);
    expect(r.properties[0]).toMatchObject({ name: "Green View", income: 400_000, expenses: 150_000, net: 250_000, units: 2, occupied: 1, occupancy: 50 });
    expect(r.months.reduce((a, m) => a + m.revenue, 0)).toBe(400_000);

    const l = await reportLedgers(ctx, period);
    expect(l.payments).toHaveLength(1);
    expect(l.expenses).toHaveLength(1);
    const meta = { orgName: "Org", periodLabel: period.label, generatedBy: "Owner", generatedAt: new Date() };
    const xlsx = await reportXlsx(r, l, meta);
    expect(xlsx.subarray(0, 2).toString()).toBe("PK");
    const pdf = await reportPdf(r, meta);
    expect(Buffer.from(pdf.subarray(0, 5)).toString()).toBe("%PDF-");
    await expect(reportLedgers(withoutPerm(ctx, "reports.export"), period)).rejects.toThrow(ForbiddenError);
  });
});
