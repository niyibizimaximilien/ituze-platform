import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "../db/client";
import { audit } from "../audit";
import { nextCode } from "../sequence";
import { assertCan, can, canSeeProperty, DomainError, NotFoundError, propertyScope, type ActorContext } from "../auth/context";
import { addMonthsClamped, buildSchedule, scheduleStatus, toDateOnly, type Frequency } from "../domain/rent";
import { addDays, daysBetween, kigaliToday } from "@/lib/dates";
import { balanceDue, OPEN_SCHEDULE } from "./rent-ledger";
import { notifyPermission } from "./notifications";
import { orgSettings } from "./settings";

type Tx = Prisma.TransactionClient;
const TX = { timeout: 30_000, maxWait: 10_000 };
export const EXPIRING_DAYS = 30;
export const RENEWAL_WINDOW_DAYS = 60;

function overlapError(e: unknown): never {
  if (e instanceof Error && /lease_no_overlap_per_unit/.test(e.message)) throw new DomainError("That unit already has a lease for those dates.", "unitId");
  throw e;
}

/** Write a lease's rent schedule (one row per period). */
async function writeSchedule(tx: Tx, lease: { id: string; organizationId: string; startDate: Date; endDate: Date; rentAmount: number; paymentFrequency: Frequency; gracePeriodDays: number }) {
  const today = kigaliToday();
  const periods = buildSchedule({ startDate: lease.startDate, endDate: lease.endDate, rentAmount: lease.rentAmount, frequency: lease.paymentFrequency });
  await tx.rentSchedule.createMany({
    data: periods.map((p) => ({ organizationId: lease.organizationId, leaseId: lease.id, ...p, status: scheduleStatus({ ...p, amountPaid: 0 }, today, lease.gracePeriodDays) })),
  });
}

/** Mark a lease live: schedule, unit occupied, tenant active; closes the lease it renews. */
async function activate(tx: Tx, ctx: ActorContext, leaseId: string) {
  const lease = await tx.lease.update({ where: { id: leaseId }, data: { status: "ACTIVE", activatedAt: new Date(), approvedById: ctx.userId } });
  await writeSchedule(tx, lease);
  await tx.unit.update({ where: { id: lease.unitId }, data: { status: "OCCUPIED" } });
  await tx.tenant.update({ where: { id: lease.tenantId }, data: { status: "ACTIVE" } });
  return lease;
}

// ── Keeping statuses true to the calendar ──

const lastSync = new Map<string, number>();

/**
 * Leases past their end date become EXPIRED (or RENEWED when a renewal
 * follows on), and their units vacant when no other lease is live. Runs at most every 5 minutes per organization, from
 * the pages that show lease or unit state.
 */
export async function syncLeaseStatuses(organizationId: string, force = false) {
  const now = Date.now();
  if (!force && now - (lastSync.get(organizationId) ?? 0) < 5 * 60_000) return;
  lastSync.set(organizationId, now);
  const today = kigaliToday();
  const ended = await db.lease.findMany({ where: { organizationId, status: "ACTIVE", endDate: { lt: today } }, select: { id: true, unitId: true, tenantId: true, renewedTo: { select: { status: true } } } });
  if (!ended.length) return;
  await db.$transaction(async (tx) => {
    const renewed = ended.filter((l) => l.renewedTo && l.renewedTo.status !== "TERMINATED").map((l) => l.id);
    await tx.lease.updateMany({ where: { id: { in: renewed } }, data: { status: "RENEWED" } });
    await tx.lease.updateMany({ where: { id: { in: ended.map((l) => l.id).filter((id) => !renewed.includes(id)) } }, data: { status: "EXPIRED" } });
    const unitIds = [...new Set(ended.map((l) => l.unitId))];
    const stillLive = await tx.lease.findMany({ where: { unitId: { in: unitIds }, status: { in: ["ACTIVE", "PENDING_APPROVAL"] } }, select: { unitId: true } });
    const live = new Set(stillLive.map((l) => l.unitId));
    await tx.unit.updateMany({ where: { id: { in: unitIds.filter((u) => !live.has(u)) }, status: "OCCUPIED" }, data: { status: "AVAILABLE" } });
    const tenantIds = [...new Set(ended.map((l) => l.tenantId))];
    const active = await tx.lease.findMany({ where: { tenantId: { in: tenantIds }, status: "ACTIVE" }, select: { tenantId: true } });
    const keep = new Set(active.map((l) => l.tenantId));
    await tx.tenant.updateMany({ where: { id: { in: tenantIds.filter((t) => !keep.has(t)) }, status: "ACTIVE" }, data: { status: "FORMER" } });
    await audit(tx, null, { organizationId, action: "lease.expire", entityType: "Lease", after: { leases: ended.map((l) => l.id) } });
  }, TX);
}

// ── Reading ──

export type LeaseTab = "all" | "active" | "expiring" | "renewal" | "pending" | "ended";

function tabWhere(tab: LeaseTab, today: Date): Prisma.LeaseWhereInput {
  switch (tab) {
    case "active": return { status: "ACTIVE" };
    case "expiring": return { status: "ACTIVE", endDate: { gte: today, lte: addDays(today, EXPIRING_DAYS) } };
    case "renewal": return { status: "ACTIVE", endDate: { gte: today, lte: addDays(today, RENEWAL_WINDOW_DAYS) }, renewedTo: null };
    case "pending": return { status: { in: ["PENDING_APPROVAL", "DRAFT"] } };
    case "ended": return { status: { in: ["EXPIRED", "TERMINATED", "RENEWED"] } };
    default: return {};
  }
}

export async function listLeases(ctx: ActorContext, opts: { tab?: LeaseTab; q?: string; propertyId?: string } = {}) {
  assertCan(ctx, "leases.view");
  await syncLeaseStatuses(ctx.organizationId);
  const today = kigaliToday();
  const yearStart = new Date(Date.UTC(today.getUTCFullYear(), 0, 1));
  const base: Prisma.LeaseWhereInput = { organizationId: ctx.organizationId, ...propertyScope(ctx), ...(opts.propertyId ? { propertyId: opts.propertyId } : {}) };
  const search: Prisma.LeaseWhereInput = opts.q
    ? { OR: [{ code: { contains: opts.q, mode: "insensitive" } }, { tenant: { fullName: { contains: opts.q, mode: "insensitive" } } }, { unit: { name: { contains: opts.q, mode: "insensitive" } } }, { property: { name: { contains: opts.q, mode: "insensitive" } } }] }
    : {};
  const [leases, active, expiring, renewal, pending, terminated] = await Promise.all([
    db.lease.findMany({
      where: { AND: [base, search, tabWhere(opts.tab ?? "all", today)] },
      orderBy: [{ status: "asc" }, { endDate: "asc" }],
      take: 500,
      select: {
        id: true, code: true, status: true, startDate: true, endDate: true, rentAmount: true, occupants: true,
        tenant: { select: { id: true, fullName: true, photoUrl: true } },
        unit: { select: { id: true, name: true } },
        property: { select: { id: true, name: true, coverImageUrl: true } },
        renewedTo: { select: { id: true } },
      },
    }),
    db.lease.count({ where: { ...base, ...tabWhere("active", today) } }),
    db.lease.count({ where: { ...base, ...tabWhere("expiring", today) } }),
    db.lease.count({ where: { ...base, ...tabWhere("renewal", today) } }),
    db.lease.count({ where: { ...base, ...tabWhere("pending", today) } }),
    db.lease.count({ where: { ...base, status: "TERMINATED", terminatedAt: { gte: yearStart } } }),
  ]);
  return {
    leases: leases.map((l) => ({ ...l, display: displayStatus(l, today) })),
    counts: { active, expiring, renewal, pending, terminatedThisYear: terminated },
  };
}

/** What a lease shows as: Active, Expiring Soon (≤30 days), Renew (≤60 days, not renewed), Renewed, Pending, Expired... */
export function displayStatus(l: { status: string; endDate: Date; renewedTo?: { id: string } | null }, today: Date) {
  if (l.status !== "ACTIVE") return l.status;
  if (l.renewedTo) return "RENEWED_AHEAD";
  const days = daysBetween(today, toDateOnly(l.endDate));
  if (days >= 0 && days <= EXPIRING_DAYS) return "EXPIRING_SOON";
  if (days >= 0 && days <= RENEWAL_WINDOW_DAYS) return "RENEWAL_DUE";
  return "ACTIVE";
}

export async function getLease(ctx: ActorContext, id: string) {
  assertCan(ctx, "leases.view");
  await syncLeaseStatuses(ctx.organizationId);
  const lease = await db.lease.findFirst({
    where: { id, organizationId: ctx.organizationId },
    include: {
      tenant: { select: { id: true, fullName: true, phone: true, photoUrl: true, email: true } },
      unit: { select: { id: true, name: true, floor: true } },
      property: { select: { id: true, name: true } },
      renewedFrom: { select: { id: true, code: true, endDate: true } },
      renewedTo: { select: { id: true, code: true, startDate: true, status: true } },
      schedules: { orderBy: { periodStart: "asc" }, select: { id: true, periodStart: true, periodEnd: true, dueDate: true, amountDue: true, amountPaid: true, status: true } },
      payments: { orderBy: { paidAt: "desc" }, take: 20, select: { id: true, reference: true, amount: true, method: true, paidAt: true, status: true } },
    },
  });
  if (!lease || !canSeeProperty(ctx, lease.propertyId)) throw new NotFoundError("Lease not found.");
  const today = kigaliToday();
  const rows = lease.schedules.filter((s) => s.status !== "WAIVED" && s.status !== "CANCELLED").map((s) => ({ ...s, graceDays: lease.gracePeriodDays }));
  return {
    lease,
    display: displayStatus(lease, today),
    owing: balanceDue(rows, today),
    totals: { due: rows.reduce((s, r) => s + r.amountDue, 0), paid: rows.reduce((s, r) => s + r.amountPaid, 0) },
    schedules: lease.schedules.map((s) => ({ ...s, live: s.status === "WAIVED" || s.status === "CANCELLED" ? s.status : scheduleStatus(s, today, lease.gracePeriodDays) })),
    daysLeft: daysBetween(today, toDateOnly(lease.endDate)),
  };
}

/** Tenants and units a new lease can be written for. */
export async function leaseFormOptions(ctx: ActorContext) {
  const [tenants, units] = await Promise.all([
    db.tenant.findMany({ where: { organizationId: ctx.organizationId, status: { in: ["PROSPECT", "ACTIVE", "FORMER"] } }, orderBy: { fullName: "asc" }, select: { id: true, fullName: true, phone: true, status: true } }),
    db.unit.findMany({
      where: { organizationId: ctx.organizationId, ...propertyScope(ctx), status: { in: ["AVAILABLE", "RESERVED"] }, property: { status: "ACTIVE" } },
      orderBy: [{ property: { name: "asc" } }, { name: "asc" }],
      select: { id: true, name: true, rentAmount: true, property: { select: { name: true } } },
    }),
  ]);
  return { tenants, units };
}

// ── Writing ──

export type LeaseInput = {
  tenantId: string;
  unitId: string;
  startDate: Date;
  endDate?: Date | null;
  rentAmount: number;
  depositAmount?: number;
  gracePeriodDays?: number;
  paymentFrequency?: Frequency;
  occupants?: number;
  terms?: string | null;
};

/**
 * Create a lease. Staff who can approve leases make it ACTIVE straight away
 * (schedule written, unit occupied); others create it PENDING_APPROVAL and
 * the unit is held as RESERVED until someone approves.
 */
export async function createLease(ctx: ActorContext, input: LeaseInput, renewedFromId?: string) {
  assertCan(ctx, "leases.manage");
  const unit = await db.unit.findFirst({ where: { id: input.unitId, organizationId: ctx.organizationId }, select: { id: true, propertyId: true, status: true, name: true } });
  if (!unit || !canSeeProperty(ctx, unit.propertyId)) throw new DomainError("Choose a unit from the list.", "unitId");
  const tenant = await db.tenant.findFirst({ where: { id: input.tenantId, organizationId: ctx.organizationId }, select: { id: true, status: true, fullName: true } });
  if (!tenant) throw new DomainError("Choose a tenant from the list.", "tenantId");
  if (tenant.status === "BLOCKED") throw new DomainError("This tenant is blocked.", "tenantId");
  if (!renewedFromId && unit.status !== "AVAILABLE" && unit.status !== "RESERVED") throw new DomainError("That unit isn't free. Pick a vacant or reserved unit.", "unitId");
  const start = toDateOnly(input.startDate);
  const end = input.endDate ? toDateOnly(input.endDate) : addDays(addMonthsClamped(start, 12), -1);
  if (end <= start) throw new DomainError("The end date must be after the start date.", "endDate");
  if (input.rentAmount <= 0) throw new DomainError("Enter the monthly rent.", "rentAmount");
  const approve = can(ctx, "leases.approve");

  try {
    return await db.$transaction(async (tx) => {
      const code = await nextCode(tx, ctx.organizationId, "lease", "LSE");
      let lease = await tx.lease.create({
        data: {
          organizationId: ctx.organizationId, code, tenantId: tenant.id, unitId: unit.id, propertyId: unit.propertyId,
          startDate: start, endDate: end, moveInDate: renewedFromId ? undefined : start, rentAmount: input.rentAmount,
          depositAmount: input.depositAmount ?? 0, depositStatus: input.depositAmount ? "HELD" : "NONE",
          gracePeriodDays: input.gracePeriodDays ?? (await orgSettings(ctx.organizationId)).gracePeriodDays, paymentFrequency: input.paymentFrequency ?? "MONTHLY",
          occupants: input.occupants ?? 1, terms: input.terms ?? null, status: "PENDING_APPROVAL", createdById: ctx.userId, renewedFromId,
        },
      });
      if (approve) lease = await activate(tx, ctx, lease.id);
      else if (!renewedFromId) await tx.unit.update({ where: { id: unit.id }, data: { status: "RESERVED" } });
      await audit(tx, ctx, { action: renewedFromId ? "lease.renew" : "lease.create", entityType: "Lease", entityId: lease.id, after: lease });
      if (!approve) await notifyPermission(tx, ctx, "leases.approve", { type: "lease_pending", title: `Lease ${code} waits for approval`, body: `${tenant.fullName} · ${unit.name}`, link: `/leases/${lease.id}`, entityType: "Lease", entityId: lease.id }, unit.propertyId);
      return lease;
    }, TX);
  } catch (e) {
    overlapError(e);
  }
}

export async function approveLease(ctx: ActorContext, id: string) {
  assertCan(ctx, "leases.approve");
  const lease = await db.lease.findFirst({ where: { id, organizationId: ctx.organizationId }, select: { id: true, status: true, propertyId: true } });
  if (!lease || !canSeeProperty(ctx, lease.propertyId)) throw new NotFoundError("Lease not found.");
  if (lease.status !== "PENDING_APPROVAL" && lease.status !== "DRAFT") throw new DomainError("Only pending leases can be approved.");
  return db.$transaction(async (tx) => {
    const after = await activate(tx, ctx, id);
    await audit(tx, ctx, { action: "lease.approve", entityType: "Lease", entityId: id, before: lease, after: { status: after.status } });
    return after;
  }, TX);
}

/** Renew: a new lease from the day after this one ends. History stays on both leases. */
export async function renewLease(ctx: ActorContext, id: string, input: { endDate: Date; rentAmount: number; terms?: string | null; gracePeriodDays?: number }) {
  assertCan(ctx, "leases.manage");
  const old = await db.lease.findFirst({ where: { id, organizationId: ctx.organizationId }, include: { renewedTo: { select: { id: true } } } });
  if (!old || !canSeeProperty(ctx, old.propertyId)) throw new NotFoundError("Lease not found.");
  if (old.renewedTo) throw new DomainError("This lease has already been renewed.");
  if (old.status !== "ACTIVE" && old.status !== "EXPIRED") throw new DomainError("Only active or recently expired leases can be renewed.");
  const start = addDays(toDateOnly(old.endDate), 1);
  return createLease(
    ctx,
    {
      tenantId: old.tenantId, unitId: old.unitId, startDate: start, endDate: input.endDate, rentAmount: input.rentAmount,
      depositAmount: old.depositAmount, gracePeriodDays: input.gracePeriodDays ?? old.gracePeriodDays, paymentFrequency: old.paymentFrequency,
      occupants: old.occupants, terms: input.terms ?? old.terms,
    },
    old.id,
  );
}

/**
 * End a lease early. Unpaid rent for periods starting after the end date is
 * cancelled; anything already owed stays owed. The unit becomes vacant.
 */
export async function terminateLease(ctx: ActorContext, id: string, input: { date: Date; reason: string; depositStatus: "HELD" | "REFUNDED" | "PARTIALLY_REFUNDED" | "FORFEITED" | "NONE" }) {
  assertCan(ctx, "leases.terminate");
  const lease = await db.lease.findFirst({ where: { id, organizationId: ctx.organizationId } });
  if (!lease || !canSeeProperty(ctx, lease.propertyId)) throw new NotFoundError("Lease not found.");
  if (lease.status !== "ACTIVE" && lease.status !== "PENDING_APPROVAL") throw new DomainError("Only active or pending leases can be terminated.");
  const date = toDateOnly(input.date);
  if (date < toDateOnly(lease.startDate) && lease.status === "ACTIVE") throw new DomainError("The end date can't be before the lease started.", "date");
  return db.$transaction(async (tx) => {
    const cancelled = await tx.rentSchedule.updateMany({ where: { leaseId: id, periodStart: { gt: date }, amountPaid: 0, status: { notIn: ["PAID", "WAIVED"] } }, data: { status: "CANCELLED" } });
    const after = await tx.lease.update({
      where: { id },
      data: { status: "TERMINATED", terminatedAt: new Date(), terminationReason: input.reason, moveOutDate: date, depositStatus: lease.depositAmount ? input.depositStatus : "NONE" },
    });
    const live = await tx.lease.count({ where: { unitId: lease.unitId, status: { in: ["ACTIVE", "PENDING_APPROVAL"] } } });
    if (!live) await tx.unit.update({ where: { id: lease.unitId }, data: { status: "AVAILABLE" } });
    const tenantLive = await tx.lease.count({ where: { tenantId: lease.tenantId, status: "ACTIVE" } });
    if (!tenantLive) await tx.tenant.update({ where: { id: lease.tenantId }, data: { status: "FORMER" } });
    await audit(tx, ctx, { action: "lease.terminate", entityType: "Lease", entityId: id, before: { status: lease.status }, after: { status: after.status, reason: input.reason, date, cancelledPeriods: cancelled.count } });
    return after;
  }, TX);
}

/** Edit what can change on a running lease without rewriting its rent: terms, occupants, grace days, deposit. */
export async function updateLeaseTerms(ctx: ActorContext, id: string, input: { terms?: string | null; occupants: number; gracePeriodDays: number; depositAmount: number }) {
  assertCan(ctx, "leases.manage");
  const before = await db.lease.findFirst({ where: { id, organizationId: ctx.organizationId } });
  if (!before || !canSeeProperty(ctx, before.propertyId)) throw new NotFoundError("Lease not found.");
  return db.$transaction(async (tx) => {
    const after = await tx.lease.update({
      where: { id },
      data: { terms: input.terms ?? null, occupants: input.occupants, gracePeriodDays: input.gracePeriodDays, depositAmount: input.depositAmount, depositStatus: input.depositAmount ? (before.depositStatus === "NONE" ? "HELD" : before.depositStatus) : "NONE" },
    });
    await audit(tx, ctx, { action: "lease.update", entityType: "Lease", entityId: id, before, after });
    return after;
  });
}

export { OPEN_SCHEDULE };
