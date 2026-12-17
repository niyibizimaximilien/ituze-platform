import { db } from "../db/client";
import { assertCan, propertyScope, type ActorContext } from "../auth/context";
import { addDays, kigaliToday, monthRange } from "@/lib/dates";
import { syncLeaseStatuses } from "./leases";

export type DashboardFilters = { propertyId?: string; month?: Date };

/**
 * Portfolio figures for the dashboard, computed from live records only.
 * - expected: rent obligations (RentSchedule) due in the month
 * - collected: COMPLETED payments received in the month
 * - outstanding: unpaid balance of every obligation already due
 * - expenses: APPROVED expenses dated in the month
 */
export async function getDashboard(ctx: ActorContext, filters: DashboardFilters = {}) {
  assertCan(ctx, "dashboard.view");
  await syncLeaseStatuses(ctx.organizationId);
  const org = ctx.organizationId;
  const scope = propertyScope(ctx);
  const propertyFilter =
    filters.propertyId && (!ctx.propertyIds || ctx.propertyIds.includes(filters.propertyId))
      ? { propertyId: filters.propertyId }
      : scope;
  const { start, end } = monthRange(filters.month);
  const today = kigaliToday();

  const propertyWhere = { organizationId: org, status: { not: "ARCHIVED" as const }, ...(propertyFilter.propertyId ? { id: propertyFilter.propertyId } : {}) };
  const unitWhere = { organizationId: org, status: { not: "INACTIVE" as const }, property: { status: { not: "ARCHIVED" as const } }, ...propertyFilter };
  const leaseWhere = { organizationId: org, ...propertyFilter };

  const [
    totalProperties, unitsByStatus, activeTenants, expected, collected, outstanding, expenses,
    pendingMaintenance, recentPayments, expiringLeases, recentMaintenance, notifications, trend,
  ] = await Promise.all([
    db.property.count({ where: propertyWhere }),
    db.unit.groupBy({ by: ["status"], where: unitWhere, _count: true }),
    db.tenant.count({
      where: { organizationId: org, status: "ACTIVE", ...(propertyFilter.propertyId ? { leases: { some: { status: "ACTIVE", ...propertyFilter } } } : {}) },
    }),
    db.rentSchedule.aggregate({
      where: { organizationId: org, dueDate: { gte: start, lt: end }, status: { notIn: ["CANCELLED", "WAIVED"] }, lease: leaseWhere },
      _sum: { amountDue: true },
    }),
    db.payment.aggregate({
      where: { organizationId: org, status: "COMPLETED", paidAt: { gte: start, lt: end }, lease: leaseWhere },
      _sum: { amount: true },
      _count: true,
    }),
    db.rentSchedule.findMany({
      where: { organizationId: org, dueDate: { lte: today }, status: { in: ["DUE", "PARTIAL", "OVERDUE", "UPCOMING"] }, lease: leaseWhere },
      select: { amountDue: true, amountPaid: true, lease: { select: { tenantId: true } } },
    }),
    db.expense.aggregate({
      where: { organizationId: org, status: "APPROVED", paidAt: { gte: start, lt: end }, ...propertyFilter },
      _sum: { amount: true },
    }),
    db.maintenanceRequest.count({
      where: { organizationId: org, status: { notIn: ["COMPLETED", "REJECTED"] }, ...propertyFilter },
    }),
    db.payment.findMany({
      where: { organizationId: org, status: { in: ["COMPLETED", "PENDING"] }, lease: leaseWhere },
      orderBy: { paidAt: "desc" },
      take: 5,
      select: {
        id: true, amount: true, paidAt: true, status: true, method: true,
        tenant: { select: { fullName: true, photoUrl: true } },
        lease: { select: { unit: { select: { name: true } }, property: { select: { name: true } } } },
      },
    }),
    db.lease.findMany({
      where: { ...leaseWhere, status: "ACTIVE", endDate: { gte: today, lte: addDays(today, 60) } },
      orderBy: { endDate: "asc" },
      take: 5,
      select: {
        id: true, endDate: true,
        tenant: { select: { fullName: true, photoUrl: true } },
        unit: { select: { name: true } },
        property: { select: { name: true } },
      },
    }),
    db.maintenanceRequest.findMany({
      where: { organizationId: org, ...propertyFilter },
      orderBy: { reportedAt: "desc" },
      take: 5,
      select: { id: true, code: true, title: true, status: true, priority: true, reportedAt: true, unit: { select: { name: true } }, property: { select: { name: true } } },
    }),
    db.notification.findMany({
      where: { organizationId: org, userId: ctx.userId },
      orderBy: { createdAt: "desc" },
      take: 5,
    }),
    incomeTrend(ctx, leaseWhere, filters.month),
  ]);

  const units = Object.fromEntries(unitsByStatus.map((g) => [g.status, g._count])) as Record<string, number>;
  const totalUnits = unitsByStatus.reduce((s, g) => s + g._count, 0);
  const occupied = units.OCCUPIED ?? 0;
  const outstandingTotal = outstanding.reduce((s, r) => s + (r.amountDue - r.amountPaid), 0);
  const tenantsInArrears = new Set(outstanding.filter((r) => r.amountDue > r.amountPaid).map((r) => r.lease.tenantId)).size;

  return {
    period: { start, end },
    totals: {
      properties: totalProperties,
      units: totalUnits,
      occupied,
      vacant: units.AVAILABLE ?? 0,
      reserved: units.RESERVED ?? 0,
      underMaintenance: units.UNDER_MAINTENANCE ?? 0,
      occupancyRate: totalUnits ? Math.round((occupied / totalUnits) * 100) : 0,
      tenants: activeTenants,
      expectedIncome: expected._sum.amountDue ?? 0,
      collected: collected._sum.amount ?? 0,
      paymentsCount: collected._count,
      outstanding: outstandingTotal,
      tenantsInArrears,
      expenses: expenses._sum.amount ?? 0,
      netOperating: (collected._sum.amount ?? 0) - (expenses._sum.amount ?? 0),
      pendingMaintenance,
    },
    trend,
    recentPayments,
    expiringLeases,
    recentMaintenance,
    notifications,
  };
}

/** Expected vs collected for the 6 Kigali calendar months ending with the selected month. */
async function incomeTrend(ctx: ActorContext, leaseWhere: object, month?: Date) {
  const OFFSET = 2 * 3600_000; // Africa/Kigali, no DST
  const anchor = new Date((month ?? new Date()).getTime() + OFFSET);
  const months = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth() - 5 + i, 1));
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() };
  });
  const start = new Date(Date.UTC(months[0].y, months[0].m, 1) - OFFSET);
  const end = new Date(Date.UTC(months[5].y, months[5].m + 1, 1) - OFFSET);
  const [schedules, payments] = await Promise.all([
    db.rentSchedule.findMany({
      where: { organizationId: ctx.organizationId, dueDate: { gte: start, lt: end }, status: { notIn: ["CANCELLED", "WAIVED"] }, lease: leaseWhere },
      select: { dueDate: true, amountDue: true },
    }),
    db.payment.findMany({
      where: { organizationId: ctx.organizationId, status: "COMPLETED", paidAt: { gte: start, lt: end }, lease: leaseWhere },
      select: { paidAt: true, amount: true },
    }),
  ]);
  const buckets = months.map(({ y, m }) => ({
    key: `${y}-${m}`,
    label: new Date(Date.UTC(y, m, 1)).toLocaleString("en-GB", { month: "short", timeZone: "UTC" }),
    expected: 0,
    collected: 0,
  }));
  const idx = new Map(buckets.map((b, i) => [b.key, i]));
  const keyOf = (d: Date, shift: number) => {
    const l = new Date(d.getTime() + shift);
    return `${l.getUTCFullYear()}-${l.getUTCMonth()}`;
  };
  for (const s of schedules) {
    const i = idx.get(keyOf(s.dueDate, 0)); // calendar date column
    if (i != null) buckets[i].expected += s.amountDue;
  }
  for (const p of payments) {
    const i = idx.get(keyOf(p.paidAt, OFFSET));
    if (i != null) buckets[i].collected += p.amount;
  }
  return buckets;
}

export async function listPropertyOptions(ctx: ActorContext) {
  return db.property.findMany({
    where: { organizationId: ctx.organizationId, status: { not: "ARCHIVED" }, ...(ctx.propertyIds ? { id: { in: [...ctx.propertyIds] } } : {}) },
    select: { id: true, name: true, rentMin: true },
    orderBy: { name: "asc" },
  });
}
