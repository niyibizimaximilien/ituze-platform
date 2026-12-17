import "server-only";
import { db } from "../db/client";
import { assertCan, can, type ActorContext } from "../auth/context";
import { addDays, daysBetween, kigaliToday, monthRange } from "@/lib/dates";
import { liveStatus, OPEN_SCHEDULE } from "./rent-ledger";

/**
 * Dashboard extras (approved 2026-12-16). Every number here is computed from
 * stored records; each block names its source so a figure can be traced:
 * - to-do: RentSchedule (overdue), Lease (ending ≤30 days), MaintenanceRequest (HIGH/URGENT open)
 * - collection rate: RentSchedule.amountPaid / amountDue for rent due in the month
 * - arrears ageing: unpaid RentSchedule balances by days since the due date
 * - vacancy cost: asking rent (Unit.rentAmount) of vacant units
 * - net income per property: COMPLETED Payment minus APPROVED Expense in the month
 * - rent calendar: RentSchedule rows due in the month
 */
export async function getInsights(ctx: ActorContext, opts: { propertyId?: string; month?: Date } = {}) {
  assertCan(ctx, "dashboard.view");
  const org = ctx.organizationId;
  const scopeIds = opts.propertyId && (!ctx.propertyIds || ctx.propertyIds.includes(opts.propertyId)) ? [opts.propertyId] : ctx.propertyIds ? [...ctx.propertyIds] : null;
  const prop = scopeIds ? { propertyId: { in: scopeIds } } : {};
  const today = kigaliToday();

  // Calendar month as date-only bounds (for @db.Date columns) and as instants (for timestamps).
  const anchor = new Date((opts.month ?? new Date()).getTime() + 2 * 3600_000);
  const y = anchor.getUTCFullYear();
  const m = anchor.getUTCMonth();
  const dStart = new Date(Date.UTC(y, m, 1));
  const dEnd = new Date(Date.UTC(y, m + 1, 1));
  const prevStart = new Date(Date.UTC(y, m - 1, 1));
  const { start: tStart, end: tEnd } = monthRange(new Date(Date.UTC(y, m, 15)));

  const seeArrears = can(ctx, "arrears.view") || can(ctx, "payments.view");
  const seeMaintenance = can(ctx, "maintenance.view");
  const seeMoney = can(ctx, "payments.view") || can(ctx, "reports.view");

  const [overdueRows, ending, urgent, thisMonth, lastMonth, vacant, payByProp, expByProp, properties, calendar] = await Promise.all([
    seeArrears
      ? db.rentSchedule.findMany({
          where: { organizationId: org, ...OPEN_SCHEDULE, dueDate: { lt: today }, lease: { status: { in: ["ACTIVE", "EXPIRED", "TERMINATED", "RENEWED"] }, ...prop } },
          orderBy: { dueDate: "asc" },
          select: {
            id: true, dueDate: true, amountDue: true, amountPaid: true,
            lease: { select: { id: true, gracePeriodDays: true, unit: { select: { name: true } }, property: { select: { name: true } }, tenant: { select: { id: true, fullName: true, phone: true, photoUrl: true } } } },
          },
        })
      : [],
    db.lease.findMany({
      where: { organizationId: org, status: "ACTIVE", endDate: { gte: today, lte: addDays(today, 30) }, ...prop },
      orderBy: { endDate: "asc" },
      take: 8,
      select: { id: true, endDate: true, unit: { select: { name: true } }, property: { select: { name: true } }, tenant: { select: { id: true, fullName: true, photoUrl: true } } },
    }),
    seeMaintenance
      ? db.maintenanceRequest.findMany({
          where: { organizationId: org, priority: { in: ["URGENT", "HIGH"] }, status: { notIn: ["COMPLETED", "REJECTED"] }, ...prop },
          orderBy: [{ priority: "desc" }, { reportedAt: "asc" }],
          take: 8,
          select: { id: true, title: true, priority: true, reportedAt: true, unit: { select: { name: true } }, property: { select: { name: true } } },
        })
      : [],
    db.rentSchedule.aggregate({ where: { organizationId: org, dueDate: { gte: dStart, lt: dEnd }, status: { notIn: ["WAIVED", "CANCELLED"] }, lease: prop }, _sum: { amountDue: true, amountPaid: true } }),
    db.rentSchedule.aggregate({ where: { organizationId: org, dueDate: { gte: prevStart, lt: dStart }, status: { notIn: ["WAIVED", "CANCELLED"] }, lease: prop }, _sum: { amountDue: true, amountPaid: true } }),
    db.unit.aggregate({ where: { organizationId: org, status: "AVAILABLE", property: { status: "ACTIVE" }, ...prop }, _sum: { rentAmount: true }, _count: true }),
    seeMoney ? db.payment.findMany({ where: { organizationId: org, status: "COMPLETED", paidAt: { gte: tStart, lt: tEnd }, lease: prop }, select: { amount: true, lease: { select: { propertyId: true } } } }) : [],
    seeMoney ? db.expense.groupBy({ by: ["propertyId"], where: { organizationId: org, status: "APPROVED", paidAt: { gte: dStart, lt: dEnd }, ...prop }, _sum: { amount: true } }) : [],
    db.property.findMany({ where: { organizationId: org, status: { not: "ARCHIVED" }, ...(scopeIds ? { id: { in: scopeIds } } : {}) }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    db.rentSchedule.findMany({
      where: { organizationId: org, dueDate: { gte: dStart, lt: dEnd }, status: { notIn: ["WAIVED", "CANCELLED"] }, lease: prop },
      orderBy: { dueDate: "asc" },
      select: { id: true, dueDate: true, amountDue: true, amountPaid: true, lease: { select: { gracePeriodDays: true, unit: { select: { name: true } }, tenant: { select: { id: true, fullName: true } } } } },
    }),
  ]);

  // Overdue = past the grace period. Ageing counts every unpaid balance already due.
  const owing = overdueRows.filter((r) => r.amountPaid < r.amountDue);
  const overdue = owing.filter((r) => liveStatus({ ...r, graceDays: r.lease.gracePeriodDays }, today) === "OVERDUE");
  const byTenant = new Map<string, { tenant: (typeof owing)[number]["lease"]["tenant"]; unit: string; property: string; amount: number; oldest: Date }>();
  for (const r of overdue) {
    const k = r.lease.tenant.id;
    const cur = byTenant.get(k) ?? { tenant: r.lease.tenant, unit: r.lease.unit.name, property: r.lease.property.name, amount: 0, oldest: r.dueDate };
    cur.amount += r.amountDue - r.amountPaid;
    if (r.dueDate < cur.oldest) cur.oldest = r.dueDate;
    byTenant.set(k, cur);
  }
  const ageing = { d0_30: 0, d31_60: 0, d60: 0 };
  for (const r of owing) {
    const days = daysBetween(r.dueDate, today);
    const bal = r.amountDue - r.amountPaid;
    if (days <= 30) ageing.d0_30 += bal;
    else if (days <= 60) ageing.d31_60 += bal;
    else ageing.d60 += bal;
  }

  const rate = (a: { _sum: { amountDue: number | null; amountPaid: number | null } }) =>
    a._sum.amountDue ? Math.round(((a._sum.amountPaid ?? 0) / a._sum.amountDue) * 100) : null;

  const income = new Map<string, number>();
  for (const p of payByProp) income.set(p.lease.propertyId, (income.get(p.lease.propertyId) ?? 0) + p.amount);
  const spend = new Map(expByProp.map((e) => [e.propertyId ?? "", e._sum.amount ?? 0]));
  const netByProperty = properties
    .map((p) => ({ id: p.id, name: p.name, income: income.get(p.id) ?? 0, expenses: spend.get(p.id) ?? 0 }))
    .map((r) => ({ ...r, net: r.income - r.expenses }))
    .sort((a, b) => a.net - b.net);

  const days = new Map<number, { id: string; tenantId: string; tenant: string; unit: string; amount: number; paid: boolean; late: boolean }[]>();
  for (const s of calendar) {
    const d = s.dueDate.getUTCDate();
    const list = days.get(d) ?? [];
    const paid = s.amountPaid >= s.amountDue;
    list.push({ id: s.id, tenantId: s.lease.tenant.id, tenant: s.lease.tenant.fullName, unit: s.lease.unit.name, amount: s.amountDue - s.amountPaid || s.amountDue, paid, late: !paid && liveStatus({ ...s, graceDays: s.lease.gracePeriodDays }, today) === "OVERDUE" });
    days.set(d, list);
  }

  return {
    visible: { arrears: seeArrears, maintenance: seeMaintenance, money: seeMoney },
    todo: {
      overdue: [...byTenant.values()].sort((a, b) => b.amount - a.amount),
      overdueTotal: [...byTenant.values()].reduce((s, t) => s + t.amount, 0),
      ending,
      urgent,
    },
    collection: {
      thisMonth: rate(thisMonth),
      lastMonth: rate(lastMonth),
      due: thisMonth._sum.amountDue ?? 0,
      paid: thisMonth._sum.amountPaid ?? 0,
    },
    ageing,
    vacancy: { units: vacant._count, monthly: vacant._sum.rentAmount ?? 0 },
    netByProperty,
    calendar: { year: y, month: m, today: today.getUTCFullYear() === y && today.getUTCMonth() === m ? today.getUTCDate() : null, days: Object.fromEntries(days) },
  };
}

export type Insights = Awaited<ReturnType<typeof getInsights>>;
