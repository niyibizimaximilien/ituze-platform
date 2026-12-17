import "server-only";
import { db } from "../db/client";
import { assertCan, propertyScope, type ActorContext } from "../auth/context";
import { kigaliToday } from "@/lib/dates";
import { PAYABLE_LEASE } from "./payments";

const DAY = 86_400_000;
const KIGALI = 2 * 3600_000;
/** Kigali midnight of a calendar date, as a UTC instant (for DateTime columns like Payment.paidAt). */
const instant = (d: Date) => new Date(d.getTime() - KIGALI);

export type Period = { from: Date; to: Date }; // calendar dates, `to` exclusive

/** Parse ?from=&to= (inclusive end in the URL); default is the year to date. */
export function parsePeriod(sp: { from?: string; to?: string; range?: string }): Period & { label: string; fromStr: string; toStr: string } {
  const today = kigaliToday();
  const ok = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00Z`) : null);
  let from = ok(sp.from);
  let toIncl = ok(sp.to);
  if (!from || !toIncl || toIncl < from) {
    toIncl = today;
    if (sp.range === "month") from = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    else if (sp.range === "6m") from = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 5, 1));
    else if (sp.range === "12m") from = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 11, 1));
    else from = new Date(Date.UTC(today.getUTCFullYear(), 0, 1));
  }
  const fmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return { from, to: new Date(toIncl.getTime() + DAY), label: `${fmt.format(from)} – ${fmt.format(toIncl)}`, fromStr: from.toISOString().slice(0, 10), toStr: toIncl.toISOString().slice(0, 10) };
}

const pct = (now: number, before: number) => (before ? Math.round(((now - before) / Math.abs(before)) * 1000) / 10 : null);

async function totals(ctx: ActorContext, p: Period) {
  const s = propertyScope(ctx);
  const org = ctx.organizationId;
  const leaseScope = { ...PAYABLE_LEASE, ...(s.propertyId ? { propertyId: s.propertyId } : {}) };
  const [due, collected, spent] = await Promise.all([
    db.rentSchedule.aggregate({ where: { organizationId: org, status: { notIn: ["WAIVED", "CANCELLED"] }, dueDate: { gte: p.from, lt: p.to }, lease: leaseScope }, _sum: { amountDue: true, amountPaid: true } }),
    db.payment.aggregate({ where: { organizationId: org, status: "COMPLETED", paidAt: { gte: instant(p.from), lt: instant(p.to) }, ...(s.propertyId ? { lease: { propertyId: s.propertyId } } : {}) }, _sum: { amount: true }, _count: true }),
    db.expense.aggregate({ where: { organizationId: org, status: "APPROVED", paidAt: { gte: p.from, lt: p.to }, ...(s.propertyId ? { propertyId: s.propertyId } : {}) }, _sum: { amount: true } }),
  ]);
  const rentDue = due._sum.amountDue ?? 0;
  const rentDuePaid = due._sum.amountPaid ?? 0;
  const c = collected._sum.amount ?? 0;
  const e = spent._sum.amount ?? 0;
  return { rentDue, collected: c, payments: collected._count, outstanding: Math.max(0, rentDue - rentDuePaid), expenses: e, net: c - e, collectionRate: rentDue ? Math.round((rentDuePaid / rentDue) * 100) : null };
}

/**
 * Everything on Financial Reports (mockups 20 and 23) for one period, with the
 * same-length period before it for comparison. Income is money actually
 * received (completed payments); rent due is what fell due in the period.
 */
export async function financialReport(ctx: ActorContext, p: Period) {
  assertCan(ctx, "reports.view");
  const s = propertyScope(ctx);
  const org = ctx.organizationId;
  const len = p.to.getTime() - p.from.getTime();
  const prev = { from: new Date(p.from.getTime() - len), to: p.from };
  const propWhere = { organizationId: org, status: { not: "ARCHIVED" as const }, ...(s.propertyId ? { id: s.propertyId } : {}) };

  const [cur, before, payments, expenses, properties, cats, prevPayments, recentExpenses] = await Promise.all([
    totals(ctx, p),
    totals(ctx, prev),
    db.payment.findMany({ where: { organizationId: org, status: "COMPLETED", paidAt: { gte: instant(p.from), lt: instant(p.to) }, ...(s.propertyId ? { lease: { propertyId: s.propertyId } } : {}) }, select: { amount: true, paidAt: true, lease: { select: { propertyId: true } } } }),
    db.expense.findMany({ where: { organizationId: org, status: "APPROVED", paidAt: { gte: p.from, lt: p.to }, ...(s.propertyId ? { propertyId: s.propertyId } : {}) }, select: { amount: true, paidAt: true, propertyId: true, categoryId: true } }),
    db.property.findMany({
      where: propWhere, orderBy: { name: "asc" },
      select: { id: true, name: true, district: true, sector: true, coverImageUrl: true, propertyType: { select: { name: true } }, units: { select: { status: true, rentAmount: true } } },
    }),
    db.expenseCategory.findMany({ where: { organizationId: org }, select: { id: true, key: true, name: true } }),
    db.payment.groupBy({ by: ["leaseId"], where: { organizationId: org, status: "COMPLETED", paidAt: { gte: instant(prev.from), lt: instant(prev.to) }, ...(s.propertyId ? { lease: { propertyId: s.propertyId } } : {}) }, _sum: { amount: true } }),
    db.expense.findMany({ where: { organizationId: org, status: "APPROVED", paidAt: { gte: p.from, lt: p.to }, ...(s.propertyId ? { propertyId: s.propertyId } : {}) }, orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }], take: 6, select: { id: true, code: true, title: true, amount: true, paidAt: true, category: { select: { key: true, name: true } } } }),
  ]);

  // Monthly series (Kigali months) across the period, capped at 24.
  const months: { key: string; label: string; revenue: number; expenses: number }[] = [];
  for (let d = new Date(Date.UTC(p.from.getUTCFullYear(), p.from.getUTCMonth(), 1)); d < p.to && months.length < 24; d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))) {
    const multiYear = p.from.getUTCFullYear() !== new Date(p.to.getTime() - DAY).getUTCFullYear();
    months.push({ key: d.toISOString().slice(0, 7), label: d.toLocaleString("en-GB", { month: "short", ...(multiYear ? { year: "2-digit" } : {}), timeZone: "UTC" }), revenue: 0, expenses: 0 });
  }
  const monthOf = (d: Date) => months.find((m) => m.key === d.toISOString().slice(0, 7));
  for (const x of payments) { const m = monthOf(new Date(x.paidAt.getTime() + KIGALI)); if (m) m.revenue += x.amount; }
  for (const x of expenses) { const m = monthOf(x.paidAt); if (m) m.expenses += x.amount; }

  // Per property.
  const income = new Map<string, number>();
  for (const x of payments) income.set(x.lease.propertyId, (income.get(x.lease.propertyId) ?? 0) + x.amount);
  const spend = new Map<string, number>();
  for (const x of expenses) if (x.propertyId) spend.set(x.propertyId, (spend.get(x.propertyId) ?? 0) + x.amount);
  const prevLeaseIds = prevPayments.map((x) => x.leaseId);
  const prevLeases = prevLeaseIds.length ? await db.lease.findMany({ where: { id: { in: prevLeaseIds } }, select: { id: true, propertyId: true } }) : [];
  const prevIncome = new Map<string, number>();
  for (const x of prevPayments) {
    const pid = prevLeases.find((l) => l.id === x.leaseId)?.propertyId;
    if (pid) prevIncome.set(pid, (prevIncome.get(pid) ?? 0) + (x._sum.amount ?? 0));
  }
  const propertyRows = properties.map((pr) => {
    const total = pr.units.filter((u) => u.status !== "INACTIVE").length;
    const occupied = pr.units.filter((u) => u.status === "OCCUPIED").length;
    const inc = income.get(pr.id) ?? 0;
    const exp = spend.get(pr.id) ?? 0;
    return {
      id: pr.id, name: pr.name, place: [pr.sector, pr.district].filter(Boolean).join(", "), photo: pr.coverImageUrl, type: pr.propertyType?.name ?? "Other",
      units: total, occupied, occupancy: total ? Math.round((occupied / total) * 100) : 0,
      income: inc, expenses: exp, net: inc - exp, change: pct(inc, prevIncome.get(pr.id) ?? 0),
    };
  });
  const orgWide = expenses.filter((x) => !x.propertyId).reduce((a, x) => a + x.amount, 0);

  // Income by property type (donut).
  const byType = new Map<string, number>();
  for (const r of propertyRows) if (r.income) byType.set(r.type, (byType.get(r.type) ?? 0) + r.income);
  const distribution = [...byType.entries()].map(([name, amount]) => ({ name, amount, share: cur.collected ? Math.round((amount / cur.collected) * 100) : 0 })).sort((a, b) => b.amount - a.amount);

  // Expenses by category.
  const byCat = new Map<string, number>();
  for (const x of expenses) byCat.set(x.categoryId, (byCat.get(x.categoryId) ?? 0) + x.amount);
  const categories = [...byCat.entries()].map(([id, amount]) => ({ ...cats.find((c) => c.id === id)!, amount, share: cur.expenses ? Math.round((amount / cur.expenses) * 100) : 0 })).sort((a, b) => b.amount - a.amount);
  const maintenanceCost = categories.find((c) => c.key === "maintenance")?.amount ?? 0;

  const unitsTotal = propertyRows.reduce((a, r) => a + r.units, 0);
  const unitsOccupied = propertyRows.reduce((a, r) => a + r.occupied, 0);
  return {
    totals: cur,
    previous: before,
    deltas: {
      rentDue: pct(cur.rentDue, before.rentDue), collected: pct(cur.collected, before.collected), outstanding: pct(cur.outstanding, before.outstanding),
      expenses: pct(cur.expenses, before.expenses), net: pct(cur.net, before.net),
    },
    months,
    properties: propertyRows.sort((a, b) => b.net - a.net),
    orgWideExpenses: orgWide,
    distribution,
    categories,
    maintenanceCost,
    occupancy: { units: unitsTotal, occupied: unitsOccupied, rate: unitsTotal ? Math.round((unitsOccupied / unitsTotal) * 100) : 0 },
    recentExpenses,
  };
}

/** Rows for the Excel / PDF export, on top of financialReport. */
export async function reportLedgers(ctx: ActorContext, p: Period) {
  assertCan(ctx, "reports.export");
  const s = propertyScope(ctx);
  const org = ctx.organizationId;
  const [payments, expenses] = await Promise.all([
    db.payment.findMany({
      where: { organizationId: org, status: "COMPLETED", paidAt: { gte: instant(p.from), lt: instant(p.to) }, ...(s.propertyId ? { lease: { propertyId: s.propertyId } } : {}) },
      orderBy: { paidAt: "asc" },
      select: { reference: true, amount: true, method: true, paidAt: true, transactionRef: true, tenant: { select: { fullName: true } }, lease: { select: { code: true, unit: { select: { name: true } }, property: { select: { name: true } } } }, receipt: { select: { number: true } } },
    }),
    db.expense.findMany({
      where: { organizationId: org, status: "APPROVED", paidAt: { gte: p.from, lt: p.to }, ...(s.propertyId ? { propertyId: s.propertyId } : {}) },
      orderBy: { paidAt: "asc" },
      select: { code: true, title: true, amount: true, paidAt: true, vendor: true, category: { select: { name: true } }, property: { select: { name: true } }, unit: { select: { name: true } } },
    }),
  ]);
  return { payments, expenses };
}
