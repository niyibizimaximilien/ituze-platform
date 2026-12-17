import "server-only";
import { db } from "../db/client";
import { audit } from "../audit";
import { assertCan, can, canSeeProperty, DomainError, NotFoundError, propertyScope, type ActorContext } from "../auth/context";
import { scheduleStatus, toDateOnly } from "../domain/rent";
import { kigaliToday } from "@/lib/dates";
import { OPEN_SCHEDULE } from "./rent-ledger";
import { PAYABLE_LEASE } from "./payments";

export const FOLLOW_UP_TYPES = ["CALL", "SMS", "EMAIL", "VISIT", "REMINDER", "NOTE", "PROMISE_TO_PAY"] as const;
export type FollowUpType = (typeof FOLLOW_UP_TYPES)[number];
export const FOLLOW_UP_LABELS: Record<FollowUpType, string> = {
  CALL: "Phone call", SMS: "SMS", EMAIL: "Email", VISIT: "Visit", REMINDER: "Reminder sent", NOTE: "Note", PROMISE_TO_PAY: "Promise to pay",
};
export const isFollowUpType = (v: string): v is FollowUpType => (FOLLOW_UP_TYPES as readonly string[]).includes(v);

export type Bucket = "0-30" | "31-60" | "60+";
export const bucketOf = (days: number): Bucket => (days <= 30 ? "0-30" : days <= 60 ? "31-60" : "60+");

const DAY = 86_400_000;

/**
 * Tenants who owe rent past the grace period, one row per tenant, largest
 * debt first. Days late count from the oldest overdue due date.
 */
export async function listArrears(ctx: ActorContext, opts: { q?: string; bucket?: Bucket } = {}) {
  assertCan(ctx, "arrears.view");
  const today = kigaliToday();
  const scope = propertyScope(ctx);
  const rows = await db.rentSchedule.findMany({
    where: {
      organizationId: ctx.organizationId, ...OPEN_SCHEDULE, dueDate: { lt: today },
      lease: { ...PAYABLE_LEASE, ...(scope.propertyId ? { propertyId: scope.propertyId } : {}) },
      ...(opts.q ? { lease: { ...PAYABLE_LEASE, ...(scope.propertyId ? { propertyId: scope.propertyId } : {}), OR: [{ tenant: { fullName: { contains: opts.q, mode: "insensitive" } } }, { unit: { name: { contains: opts.q, mode: "insensitive" } } }, { property: { name: { contains: opts.q, mode: "insensitive" } } }] } } : {}),
    },
    orderBy: { dueDate: "asc" },
    select: {
      id: true, dueDate: true, amountDue: true, amountPaid: true,
      lease: { select: { id: true, code: true, status: true, gracePeriodDays: true, tenant: { select: { id: true, fullName: true, phone: true, photoUrl: true } }, unit: { select: { id: true, name: true } }, property: { select: { id: true, name: true } } } },
    },
  });
  type Row = { tenant: (typeof rows)[number]["lease"]["tenant"]; leases: Map<string, { id: string; code: string; status: string; unit: string; property: string }>; amount: number; oldest: Date; periods: number; leaseId: string; unit: string; property: string };
  const byTenant = new Map<string, Row>();
  for (const r of rows) {
    if (scheduleStatus(r, today, r.lease.gracePeriodDays) !== "OVERDUE") continue;
    const t = r.lease.tenant;
    const bal = r.amountDue - r.amountPaid;
    const cur = byTenant.get(t.id) ?? { tenant: t, leases: new Map(), amount: 0, oldest: r.dueDate, periods: 0, leaseId: r.lease.id, unit: r.lease.unit.name, property: r.lease.property.name };
    cur.amount += bal;
    cur.periods += 1;
    if (r.dueDate < cur.oldest) cur.oldest = r.dueDate;
    cur.leases.set(r.lease.id, { id: r.lease.id, code: r.lease.code, status: r.lease.status, unit: r.lease.unit.name, property: r.lease.property.name });
    byTenant.set(t.id, cur);
  }
  const tenantIds = [...byTenant.keys()];
  const followUps = tenantIds.length
    ? await db.arrearsFollowUp.findMany({ where: { organizationId: ctx.organizationId, tenantId: { in: tenantIds } }, orderBy: { createdAt: "desc" }, distinct: ["tenantId"], select: { tenantId: true, type: true, createdAt: true, promisedAmount: true, promisedDate: true, note: true } })
    : [];
  const last = new Map(followUps.map((f) => [f.tenantId, f]));
  const all = [...byTenant.values()].map((r) => {
    const daysLate = Math.round((today.getTime() - toDateOnly(r.oldest).getTime()) / DAY);
    return { ...r, leases: [...r.leases.values()], daysLate, bucket: bucketOf(daysLate), lastFollowUp: last.get(r.tenant.id) ?? null };
  }).sort((a, b) => b.amount - a.amount);
  const summary = {
    total: all.reduce((s, r) => s + r.amount, 0),
    tenants: all.length,
    buckets: (["0-30", "31-60", "60+"] as Bucket[]).map((b) => ({ bucket: b, amount: all.filter((r) => r.bucket === b).reduce((s, r) => s + r.amount, 0), count: all.filter((r) => r.bucket === b).length })),
    promises: all.filter((r) => r.lastFollowUp?.type === "PROMISE_TO_PAY" && r.lastFollowUp.promisedDate && toDateOnly(r.lastFollowUp.promisedDate) >= today).length,
  };
  return { rows: opts.bucket ? all.filter((r) => r.bucket === opts.bucket) : all, summary };
}

/** One tenant's overdue periods across all their leases, plus the follow-up history. */
export async function getTenantArrears(ctx: ActorContext, tenantId: string) {
  assertCan(ctx, "arrears.view");
  const tenant = await db.tenant.findFirst({ where: { id: tenantId, organizationId: ctx.organizationId }, select: { id: true, code: true, fullName: true, phone: true, email: true, photoUrl: true, status: true } });
  if (!tenant) throw new NotFoundError("Tenant not found.");
  const today = kigaliToday();
  const schedules = await db.rentSchedule.findMany({
    where: { organizationId: ctx.organizationId, ...OPEN_SCHEDULE, dueDate: { lte: today }, lease: { tenantId, ...PAYABLE_LEASE } },
    orderBy: { dueDate: "asc" },
    select: { id: true, periodStart: true, periodEnd: true, dueDate: true, amountDue: true, amountPaid: true, lease: { select: { id: true, code: true, propertyId: true, gracePeriodDays: true, unit: { select: { name: true } }, property: { select: { name: true } } } } },
  });
  const visible = schedules.filter((s) => canSeeProperty(ctx, s.lease.propertyId));
  if (schedules.length && !visible.length) throw new NotFoundError("Tenant not found.");
  const periods = visible.map((s) => ({ ...s, state: scheduleStatus(s, today, s.lease.gracePeriodDays), balance: s.amountDue - s.amountPaid, daysLate: Math.round((today.getTime() - toDateOnly(s.dueDate).getTime()) / DAY) }));
  const overdue = periods.filter((p) => p.state === "OVERDUE");
  const followUps = await db.arrearsFollowUp.findMany({ where: { organizationId: ctx.organizationId, tenantId }, orderBy: { createdAt: "desc" }, take: 50 });
  const authors = [...new Set(followUps.map((f) => f.createdById).filter((x): x is string => !!x))];
  const users = authors.length ? await db.user.findMany({ where: { id: { in: authors } }, select: { id: true, fullName: true } }) : [];
  const leases = await db.lease.findMany({ where: { tenantId, organizationId: ctx.organizationId, ...propertyScope(ctx) }, orderBy: { startDate: "desc" }, select: { id: true, code: true, status: true, unit: { select: { name: true } }, property: { select: { name: true } } } });
  return {
    tenant,
    periods,
    overdueTotal: overdue.reduce((s, p) => s + p.balance, 0),
    dueTotal: periods.reduce((s, p) => s + p.balance, 0),
    oldest: overdue[0]?.dueDate ?? null,
    daysLate: overdue[0]?.daysLate ?? 0,
    followUps: followUps.map((f) => ({ ...f, by: users.find((u) => u.id === f.createdById)?.fullName ?? null })),
    leases,
  };
}

export type FollowUpInput = { tenantId: string; leaseId?: string | null; type: FollowUpType; note?: string | null; promisedAmount?: number | null; promisedDate?: Date | null };

export async function logFollowUp(ctx: ActorContext, input: FollowUpInput) {
  assertCan(ctx, "arrears.follow_up");
  const tenant = await db.tenant.findFirst({ where: { id: input.tenantId, organizationId: ctx.organizationId }, select: { id: true } });
  if (!tenant) throw new NotFoundError("Tenant not found.");
  if (input.leaseId) {
    const lease = await db.lease.findFirst({ where: { id: input.leaseId, tenantId: tenant.id, organizationId: ctx.organizationId }, select: { propertyId: true } });
    if (!lease || !canSeeProperty(ctx, lease.propertyId)) throw new DomainError("Choose one of this tenant's leases.", "leaseId");
  }
  if (input.type === "PROMISE_TO_PAY") {
    if (!input.promisedAmount || input.promisedAmount <= 0) throw new DomainError("Enter the amount they promised.", "promisedAmount");
    if (!input.promisedDate) throw new DomainError("Enter the date they promised to pay by.", "promisedDate");
    if (toDateOnly(input.promisedDate) < kigaliToday()) throw new DomainError("The promised date should be today or later.", "promisedDate");
  }
  if (input.type !== "REMINDER" && input.type !== "PROMISE_TO_PAY" && !input.note?.trim()) throw new DomainError("Write a short note of what was said.", "note");
  return db.$transaction(async (tx) => {
    const f = await tx.arrearsFollowUp.create({
      data: {
        organizationId: ctx.organizationId, tenantId: tenant.id, leaseId: input.leaseId ?? null, type: input.type, note: input.note?.trim() || null,
        promisedAmount: input.type === "PROMISE_TO_PAY" ? input.promisedAmount : null, promisedDate: input.type === "PROMISE_TO_PAY" ? input.promisedDate : null, createdById: ctx.userId,
      },
    });
    await audit(tx, ctx, { action: "arrears.follow_up", entityType: "Tenant", entityId: tenant.id, after: f });
    return f;
  });
}

/** Log a one-click WhatsApp/SMS reminder. Quietly skipped for staff without follow-up rights. */
export async function logReminder(ctx: ActorContext, input: { tenantId: string; leaseId?: string | null; channel: "WhatsApp" | "SMS"; amount: number }) {
  if (!can(ctx, "arrears.follow_up")) return null;
  return logFollowUp(ctx, { tenantId: input.tenantId, leaseId: input.leaseId, type: "REMINDER", note: `${input.channel} reminder for RWF ${input.amount.toLocaleString("en-RW")}` });
}
